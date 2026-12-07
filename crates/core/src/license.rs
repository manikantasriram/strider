//! Licensing: every feature free for a 14-day trial, then a one-time licence.
//!
//! - The store (Dodo Payments, or a mock for testing) and its product id
//!   live in `config/license.json`, compiled in.
//! - State is kept in `license.json` next to the settings, signed with an
//!   HMAC keyed to this PC's Windows machine ID: editing the file, or copying
//!   it to another PC, is noticed. The trial start is also kept (signed) in
//!   the registry, so deleting the file doesn't restart the trial.
//! - Turning the clock back doesn't extend the trial: time never goes below
//!   the last time Strider saw.
//! - A licence is re-checked online once a day; offline, it keeps working
//!   for [`GRACE_DAYS`] since the last successful check.
//!
//! The source is public, so this keeps honest people honest; it doesn't try
//! to stop someone determined.

use std::path::PathBuf;

use hmac::{Hmac, KeyInit, Mac};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::Sha256;
use strider_platform::{net, registry};

pub const PRODUCT_NAME: &str = "Strider";
pub const SUPPORT_EMAIL: &str = "strider.support@gmail.com";
pub const TRIAL_DAYS: i64 = 14;
/// A licence works offline this long after its last successful check.
pub(crate) const GRACE_DAYS: i64 = 14;
/// Re-check a licence online this often.
pub(crate) const REVALIDATE_SECS: i64 = 24 * 3600;
const DAY: i64 = 24 * 3600;
/// Mixed into the signing key. Public (the repo is public): the machine ID
/// is what makes a copied file fail.
const SALT: &str = "strider-licence-v1:";

// ---------------------------------------------------------------- config

/// What `config/license.json` says.
#[derive(Clone, Debug, Deserialize)]
#[serde(default)]
pub struct LicenseConfig {
    /// "dodo" or "mock".
    pub provider: String,
    pub dodo: DodoConfig,
    pub checkout_url: String,
    pub price: String,
    pub launch_price: String,
    pub launch_note: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(default)]
pub struct DodoConfig {
    /// "live" or "test".
    pub environment: String,
    pub product_id: Option<String>,
}

impl Default for DodoConfig {
    fn default() -> Self {
        DodoConfig {
            environment: "live".into(),
            product_id: None,
        }
    }
}

impl Default for LicenseConfig {
    fn default() -> Self {
        LicenseConfig {
            provider: "mock".into(),
            dodo: DodoConfig::default(),
            // The website (never a domain Strider doesn't own).
            checkout_url: "https://striderwm.vercel.app/".into(),
            price: "$19".into(),
            launch_price: "$12".into(),
            launch_note: "Launch price for the first 500 buyers or until 24 December 2026".into(),
        }
    }
}

impl LicenseConfig {
    /// The compiled-in config (falls back to mock if it can't be read).
    /// Debug builds let the licence tests pick the store with
    /// `STRIDER_LICENSE_PROVIDER` (e.g. `mock`); release builds ignore it.
    pub fn current() -> LicenseConfig {
        let mut c: LicenseConfig =
            serde_json::from_str(include_str!("../../../config/license.json")).unwrap_or_default();
        if cfg!(debug_assertions)
            && let Ok(p) = std::env::var("STRIDER_LICENSE_PROVIDER")
        {
            c.provider = p;
        }
        c
    }

    pub fn is_mock(&self) -> bool {
        self.provider != "dodo"
    }
}

// ----------------------------------------------------------------- state

/// What `license.json` holds (inside a signed envelope).
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Record {
    /// Unix seconds when the trial started.
    pub trial_start: i64,
    /// The latest time Strider has seen (clock rollback guard).
    pub last_seen: i64,
    pub key: Option<String>,
    pub instance_id: Option<String>,
    /// Last successful online check.
    pub validated_at: Option<i64>,
    /// The provider said the key is no longer valid (refunded, disabled...).
    pub revoked: bool,
}

#[derive(Serialize, Deserialize)]
struct Envelope {
    data: String,
    sig: String,
}

/// Where Strider stands.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum LicenseState {
    /// Trial running, `days_left` whole or part days to go.
    #[serde(rename_all = "camelCase")]
    Trial { days_left: i64 },
    /// Trial over and no licence.
    Expired,
    /// Licensed. `offline_days_left` counts down while checks can't reach
    /// the server.
    #[serde(rename_all = "camelCase")]
    Licensed {
        key_hint: String,
        offline_days_left: i64,
    },
    /// Licensed, but not checked online for longer than the grace period.
    #[serde(rename_all = "camelCase")]
    CheckOverdue { key_hint: String },
}

impl LicenseState {
    /// May Strider arrange windows?
    pub fn allows_tiling(&self) -> bool {
        matches!(
            self,
            LicenseState::Trial { .. } | LicenseState::Licensed { .. }
        )
    }
}

/// `ABCD-...-WXYZ` -> `•••• WXYZ`.
pub(crate) fn key_hint(key: &str) -> String {
    let chars: Vec<char> = key.chars().collect();
    let tail: String = chars[chars.len().saturating_sub(4)..].iter().collect();
    format!("•••• {tail}")
}

/// The pure decision: where does `rec` stand at `now`? `tampered` means the
/// signature didn't match (edited or copied): no trial left then.
pub(crate) fn evaluate(rec: &Record, now: i64, tampered: bool) -> LicenseState {
    let now = now.max(rec.last_seen);
    if let Some(key) = rec.key.as_deref().filter(|_| !rec.revoked) {
        let hint = key_hint(key);
        let checked = rec.validated_at.unwrap_or(0);
        let left = GRACE_DAYS * DAY - (now - checked);
        return if left > 0 && !tampered {
            LicenseState::Licensed {
                key_hint: hint,
                offline_days_left: (left + DAY - 1) / DAY,
            }
        } else {
            LicenseState::CheckOverdue { key_hint: hint }
        };
    }
    if tampered {
        return LicenseState::Expired;
    }
    let left = TRIAL_DAYS * DAY - (now - rec.trial_start);
    if left > 0 {
        LicenseState::Trial {
            days_left: (left + DAY - 1) / DAY,
        }
    } else {
        LicenseState::Expired
    }
}

fn signing_key() -> Vec<u8> {
    let machine = registry::machine_guid().unwrap_or_else(|| "no-machine-id".into());
    format!("{SALT}{machine}").into_bytes()
}

fn sign(data: &str) -> String {
    let Ok(mut mac) = Hmac::<Sha256>::new_from_slice(&signing_key()) else {
        return String::new();
    };
    mac.update(data.as_bytes());
    mac.finalize()
        .into_bytes()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// The registry value holding the trial start. Debug test runs with their
/// own `STRIDER_HOME` use a separate value, so they never touch the real one.
fn reg_name() -> &'static str {
    if cfg!(debug_assertions) && std::env::var_os("STRIDER_HOME").is_some() {
        "ts-test"
    } else {
        "ts"
    }
}

fn path() -> PathBuf {
    crate::settings::Settings::path().with_file_name("license.json")
}

/// "Now" in unix seconds. Debug builds let tests fake the clock with
/// `STRIDER_FAKE_NOW`.
pub fn now() -> i64 {
    #[cfg(debug_assertions)]
    if let Some(t) = std::env::var("STRIDER_FAKE_NOW")
        .ok()
        .and_then(|v| v.parse().ok())
    {
        return t;
    }
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// The licence state, loaded from disk.
#[derive(Clone, Debug)]
pub struct License {
    pub rec: Record,
    pub tampered: bool,
    pub config: LicenseConfig,
}

impl License {
    /// Load (or start a trial). Never fails: a broken file counts as
    /// tampered, a missing one falls back to the registry copy.
    pub fn load() -> License {
        let config = LicenseConfig::current();
        let t = now();
        let from_file = std::fs::read_to_string(path()).ok().map(|text| {
            match serde_json::from_str::<Envelope>(&text) {
                Ok(env) if sign(&env.data) == env.sig => (
                    serde_json::from_str::<Record>(&env.data).unwrap_or_default(),
                    false,
                ),
                // Edited or copied: keep any key (it can be re-checked
                // online) but the trial is over.
                Ok(env) => (
                    serde_json::from_str::<Record>(&env.data).unwrap_or_default(),
                    true,
                ),
                Err(_) => (Record::default(), true),
            }
        });
        let reg_start = registry::read_user(reg_name()).and_then(|v| {
            let (ts, sig) = v.split_once('.')?;
            (sign(&format!("ts:{ts}")) == sig)
                .then(|| ts.parse::<i64>().ok())
                .flatten()
        });
        let (mut rec, tampered) = match from_file {
            Some(x) => x,
            None => match reg_start {
                // The file is gone but the registry remembers the trial.
                Some(ts) => (
                    Record {
                        trial_start: ts,
                        last_seen: ts,
                        ..Record::default()
                    },
                    false,
                ),
                None => (
                    Record {
                        trial_start: t,
                        last_seen: t,
                        ..Record::default()
                    },
                    false,
                ),
            },
        };
        // The registry copy wins if the file claims a later trial start.
        if let Some(ts) = reg_start
            && ts < rec.trial_start
        {
            rec.trial_start = ts;
        }
        let mut lic = License {
            rec,
            tampered,
            config,
        };
        lic.touch(t);
        lic
    }

    /// Remember the latest time seen and save.
    pub fn touch(&mut self, t: i64) {
        self.rec.last_seen = self.rec.last_seen.max(t);
        self.save();
    }

    pub fn state(&self) -> LicenseState {
        evaluate(&self.rec, now(), self.tampered)
    }

    /// Write the signed file and the registry copy of the trial start.
    pub fn save(&self) {
        let Ok(data) = serde_json::to_string(&self.rec) else {
            return;
        };
        let env = Envelope {
            sig: sign(&data),
            data,
        };
        if let Ok(text) = serde_json::to_string_pretty(&env) {
            let p = path();
            if let Some(dir) = p.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            let tmp = p.with_extension("json.tmp");
            if std::fs::write(&tmp, text).is_ok() {
                let _ = std::fs::rename(tmp, p);
            }
        }
        if !self.tampered {
            let ts = self.rec.trial_start;
            registry::write_user(reg_name(), &format!("{ts}.{}", sign(&format!("ts:{ts}"))));
        }
    }

    /// Activate `key` on this PC.
    pub fn activate(&mut self, key: &str) -> Result<LicenseState, String> {
        let key = key.trim();
        if key.len() < 8 {
            return Err("That doesn't look like a licence key. Check it and try again.".into());
        }
        let name = machine_name();
        let instance = provider_activate(&self.config, key, &name).map_err(|e| e.message())?;
        self.rec.key = Some(key.to_string());
        self.rec.instance_id = Some(instance);
        self.rec.validated_at = Some(now());
        self.rec.revoked = false;
        // A successful activation clears a "tampered" mark: the server vouched.
        self.tampered = false;
        self.save();
        Ok(self.state())
    }

    /// Re-check the licence online (at most once a day unless something is
    /// wrong). Offline is fine: the grace period covers it. Returns true if
    /// the state changed.
    pub fn revalidate(&mut self) -> bool {
        let Some(key) = self.rec.key.clone() else {
            return false;
        };
        let fresh = self
            .rec
            .validated_at
            .is_some_and(|v| now() - v < REVALIDATE_SECS);
        if fresh && !self.tampered {
            return false;
        }
        let instance = self.rec.instance_id.clone();
        match provider_validate(&self.config, &key, instance.as_deref()) {
            Ok(true) => {
                self.rec.validated_at = Some(now());
                self.rec.revoked = false;
                self.tampered = false;
                self.save();
                true
            }
            Ok(false) => {
                self.rec.revoked = true;
                self.save();
                true
            }
            Err(_) => false,
        }
    }

    /// Re-check online now, even if checked recently. Returns true if the
    /// store answered.
    pub fn revalidate_now(&mut self) -> bool {
        let last_good = self.rec.validated_at.take();
        if self.revalidate() {
            return true;
        }
        // Offline: keep the last good check so the grace period holds.
        self.rec.validated_at = last_good;
        false
    }

    /// Release this PC's activation (so the key can move to another PC).
    pub fn deactivate(&mut self) -> Result<LicenseState, String> {
        let (Some(key), Some(instance)) = (self.rec.key.clone(), self.rec.instance_id.clone())
        else {
            return Err("There's no licence on this PC.".into());
        };
        provider_deactivate(&self.config, &key, &instance).map_err(|e| e.message())?;
        self.rec.key = None;
        self.rec.instance_id = None;
        self.rec.validated_at = None;
        self.rec.revoked = false;
        self.save();
        Ok(self.state())
    }
}

fn machine_name() -> String {
    std::env::var("COMPUTERNAME").unwrap_or_else(|_| "Windows PC".into())
}

// -------------------------------------------------------------- providers

/// Why a licence call failed.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum CallError {
    Offline,
    Rejected(String),
}

impl CallError {
    fn message(&self) -> String {
        match self {
            CallError::Offline => {
                "Couldn't reach the licence server. Check your internet connection and try again."
                    .into()
            }
            CallError::Rejected(m) => m.clone(),
        }
    }
}

/// A licence store. Dodo Payments today; another store (Gumroad, ...) is
/// one more implementation and one more name in `config/license.json`.
pub(crate) trait Provider {
    /// Activate `key` for this PC (`name`); returns the activation's id.
    fn activate(&self, key: &str, name: &str) -> Result<String, CallError>;
    /// Is `key` (and this PC's activation) still good?
    fn validate(&self, key: &str, instance: Option<&str>) -> Result<bool, CallError>;
    /// Free this PC's activation.
    fn deactivate(&self, key: &str, instance: &str) -> Result<(), CallError>;
}

/// The provider `config/license.json` names (anything unknown is the mock).
pub(crate) fn provider(cfg: &LicenseConfig) -> Box<dyn Provider> {
    match cfg.provider.as_str() {
        "dodo" => Box::new(Dodo {
            host: if cfg.dodo.environment == "test" {
                "test.dodopayments.com"
            } else {
                "live.dodopayments.com"
            },
            product_id: cfg.dodo.product_id.clone(),
        }),
        _ => Box::new(Mock),
    }
}

fn provider_activate(cfg: &LicenseConfig, key: &str, name: &str) -> Result<String, CallError> {
    provider(cfg).activate(key, name)
}
fn provider_validate(
    cfg: &LicenseConfig,
    key: &str,
    instance: Option<&str>,
) -> Result<bool, CallError> {
    provider(cfg).validate(key, instance)
}
fn provider_deactivate(cfg: &LicenseConfig, key: &str, instance: &str) -> Result<(), CallError> {
    provider(cfg).deactivate(key, instance)
}

fn offline_forced() -> bool {
    std::env::var_os("STRIDER_LICENSE_OFFLINE").is_some()
}

/// Friendly words for a store's error message.
fn friendly(msg: &str) -> String {
    let m = msg.to_lowercase();
    if m.contains("activation limit") || m.contains("limit reached") {
        "This key is already active on another PC (its maximum). Deactivate it there first (Settings → Licence) or contact support.".into()
    } else if m.contains("not found") {
        "That licence key wasn't recognised. Check it and try again.".into()
    } else if m.contains("expired") {
        "This licence key has expired.".into()
    } else if m.contains("disabled") || m.contains("inactive") || m.contains("not active") {
        "This licence key is no longer active (refunded or disabled).".into()
    } else if msg.is_empty() {
        "The licence server turned the key down.".into()
    } else {
        msg.to_string()
    }
}

/// Dodo Payments' public licence endpoints (no API key):
/// <https://docs.dodopayments.com/features/license-keys>.
struct Dodo {
    host: &'static str,
    /// If set, keys for other products are turned down.
    product_id: Option<String>,
}

impl Dodo {
    fn call(&self, path: &str, body: Value) -> Result<(u16, Value), CallError> {
        if offline_forced() {
            return Err(CallError::Offline);
        }
        let (status, text) = net::post(
            self.host,
            path,
            "application/json",
            &body.to_string(),
            10_000,
        )
        .map_err(|_| CallError::Offline)?;
        if status >= 500 {
            return Err(CallError::Offline);
        }
        Ok((status, serde_json::from_str(&text).unwrap_or(Value::Null)))
    }
}

/// Read Dodo's reply to `POST /licenses/activate` (201 on success).
fn dodo_activated(status: u16, v: &Value, product_id: Option<&str>) -> Result<String, CallError> {
    match status {
        200..=299 => {}
        403 => return Err(CallError::Rejected(friendly("License key is inactive."))),
        404 => return Err(CallError::Rejected(friendly("License key not found."))),
        422 => return Err(CallError::Rejected(friendly("Activation limit reached."))),
        _ => {
            return Err(CallError::Rejected(friendly(
                v["message"].as_str().unwrap_or(""),
            )));
        }
    }
    if let Some(want) = product_id
        && v["product"]["product_id"].as_str() != Some(want)
    {
        return Err(CallError::Rejected(
            "This key is for a different product.".into(),
        ));
    }
    v["id"].as_str().map(str::to_string).ok_or_else(|| {
        CallError::Rejected("The licence server's reply was missing the activation.".into())
    })
}

/// Read Dodo's reply to `POST /licenses/validate`.
fn dodo_valid(status: u16, v: &Value) -> Result<bool, CallError> {
    if (200..300).contains(&status) {
        Ok(v["valid"].as_bool() == Some(true))
    } else {
        // 422 "invalid request": not a verdict on the key; try again later.
        Err(CallError::Rejected(friendly(
            v["message"].as_str().unwrap_or(""),
        )))
    }
}

impl Provider for Dodo {
    fn activate(&self, key: &str, name: &str) -> Result<String, CallError> {
        let (status, v) = self.call(
            "/licenses/activate",
            serde_json::json!({ "license_key": key, "name": name }),
        )?;
        dodo_activated(status, &v, self.product_id.as_deref())
    }

    fn validate(&self, key: &str, instance: Option<&str>) -> Result<bool, CallError> {
        let mut body = serde_json::json!({ "license_key": key });
        if let Some(i) = instance {
            body["license_key_instance_id"] = Value::String(i.to_string());
        }
        let (status, v) = self.call("/licenses/validate", body)?;
        dodo_valid(status, &v)
    }

    fn deactivate(&self, key: &str, instance: &str) -> Result<(), CallError> {
        let (status, v) = self.call(
            "/licenses/deactivate",
            serde_json::json!({ "license_key": key, "license_key_instance_id": instance }),
        )?;
        match status {
            200..=299 => Ok(()),
            // Already gone on the store's side: nothing left to free.
            403 | 404 => Ok(()),
            _ => Err(CallError::Rejected(friendly(
                v["message"].as_str().unwrap_or(""),
            ))),
        }
    }
}

/// Mock store for testing: STRIDER-TEST-VALID-* keys work, STRIDER-TEST-LIMIT
/// hits the activation limit, STRIDER-TEST-REVOKED activates but fails its
/// next check, anything else is unknown.
struct Mock;

fn mock(op: &str, key: &str) -> Result<Value, CallError> {
    if offline_forced() {
        return Err(CallError::Offline);
    }
    let k = key.to_ascii_uppercase();
    let tail: String = k
        .chars()
        .rev()
        .take(4)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    let valid = k.starts_with("STRIDER-TEST-VALID");
    let revoked = k.starts_with("STRIDER-TEST-REVOKED");
    match op {
        "activate" if valid || revoked => {
            Ok(serde_json::json!({ "id": format!("lki_mock{tail}") }))
        }
        "activate" if k.starts_with("STRIDER-TEST-LIMIT") => {
            Err(CallError::Rejected(friendly("Activation limit reached.")))
        }
        "validate" if valid => Ok(Value::Bool(true)),
        "validate" if revoked => Ok(Value::Bool(false)),
        "deactivate" if valid || revoked => Ok(Value::Bool(true)),
        _ => Err(CallError::Rejected(friendly("License key not found."))),
    }
}

impl Provider for Mock {
    fn activate(&self, key: &str, _name: &str) -> Result<String, CallError> {
        let v = mock("activate", key)?;
        Ok(v["id"].as_str().unwrap_or("lki_mock").to_string())
    }

    fn validate(&self, key: &str, _instance: Option<&str>) -> Result<bool, CallError> {
        match mock("validate", key) {
            Ok(v) => Ok(v.as_bool() == Some(true)),
            Err(CallError::Rejected(_)) => Ok(false),
            Err(e) => Err(e),
        }
    }

    fn deactivate(&self, key: &str, _instance: &str) -> Result<(), CallError> {
        mock("deactivate", key).map(|_| ())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const T0: i64 = 1_800_000_000;

    fn rec() -> Record {
        Record {
            trial_start: T0,
            last_seen: T0,
            ..Record::default()
        }
    }

    #[test]
    fn a_fresh_trial_has_fourteen_days_and_counts_down() {
        assert_eq!(
            evaluate(&rec(), T0, false),
            LicenseState::Trial { days_left: 14 }
        );
        assert_eq!(
            evaluate(&rec(), T0 + 3 * DAY + 60, false),
            LicenseState::Trial { days_left: 11 }
        );
        assert_eq!(
            evaluate(&rec(), T0 + 14 * DAY - 1, false),
            LicenseState::Trial { days_left: 1 }
        );
    }

    #[test]
    fn the_trial_ends_after_fourteen_days() {
        assert_eq!(
            evaluate(&rec(), T0 + 14 * DAY, false),
            LicenseState::Expired
        );
        assert!(!LicenseState::Expired.allows_tiling());
        assert!(LicenseState::Trial { days_left: 2 }.allows_tiling());
    }

    #[test]
    fn turning_the_clock_back_does_not_extend_the_trial() {
        let mut r = rec();
        r.last_seen = T0 + 20 * DAY; // Strider already saw day 20
        assert_eq!(evaluate(&r, T0 + DAY, false), LicenseState::Expired);
    }

    #[test]
    fn an_edited_or_copied_file_ends_the_trial() {
        assert_eq!(evaluate(&rec(), T0, true), LicenseState::Expired);
    }

    #[test]
    fn a_licence_works_offline_for_the_grace_period_then_needs_a_check() {
        let mut r = rec();
        r.key = Some("ABCD-EFGH-IJKL-WXYZ".into());
        r.validated_at = Some(T0 + 20 * DAY);
        let s = evaluate(&r, T0 + 21 * DAY, false);
        assert_eq!(
            s,
            LicenseState::Licensed {
                key_hint: "•••• WXYZ".into(),
                offline_days_left: 13
            }
        );
        assert!(s.allows_tiling());
        let late = evaluate(&r, T0 + 20 * DAY + GRACE_DAYS * DAY, false);
        assert_eq!(
            late,
            LicenseState::CheckOverdue {
                key_hint: "•••• WXYZ".into()
            }
        );
        assert!(!late.allows_tiling());
    }

    #[test]
    fn a_revoked_key_falls_back_to_the_trial_clock() {
        let mut r = rec();
        r.key = Some("ABCD-EFGH-IJKL-WXYZ".into());
        r.revoked = true;
        assert_eq!(evaluate(&r, T0 + 30 * DAY, false), LicenseState::Expired);
    }

    #[test]
    fn mock_store_accepts_test_keys_and_reports_limits() {
        assert!(mock("activate", "STRIDER-TEST-VALID-0001").is_ok());
        assert!(
            matches!(mock("activate", "STRIDER-TEST-LIMIT-1"), Err(CallError::Rejected(m)) if m.contains("maximum"))
        );
        assert!(
            matches!(mock("activate", "NOPE-1234-5678"), Err(CallError::Rejected(m)) if m.contains("recognised"))
        );
    }

    #[test]
    fn dodo_replies_are_read_per_its_docs() {
        let ok = serde_json::json!({ "id": "lki_123", "product": { "product_id": "pdt_1" } });
        assert_eq!(
            dodo_activated(201, &ok, Some("pdt_1")),
            Ok("lki_123".into())
        );
        assert!(
            matches!(dodo_activated(201, &ok, Some("pdt_2")), Err(CallError::Rejected(m)) if m.contains("different product"))
        );
        assert!(
            matches!(dodo_activated(422, &Value::Null, None), Err(CallError::Rejected(m)) if m.contains("maximum"))
        );
        assert!(
            matches!(dodo_activated(404, &Value::Null, None), Err(CallError::Rejected(m)) if m.contains("recognised"))
        );
        assert!(
            matches!(dodo_activated(403, &Value::Null, None), Err(CallError::Rejected(m)) if m.contains("no longer active"))
        );
        assert_eq!(
            dodo_valid(200, &serde_json::json!({ "valid": true })),
            Ok(true)
        );
        assert_eq!(
            dodo_valid(200, &serde_json::json!({ "valid": false })),
            Ok(false)
        );
        assert!(dodo_valid(422, &Value::Null).is_err());
    }
    #[test]
    fn key_hints_show_only_the_last_four() {
        assert_eq!(key_hint("ABCD-EFGH-IJKL-WXYZ"), "•••• WXYZ");
        assert_eq!(key_hint("AB"), "•••• AB");
    }

    #[test]
    fn the_compiled_in_config_parses() {
        let c = LicenseConfig::current();
        assert_eq!(c.price, "$19");
        assert_eq!(c.launch_price, "$12");
    }

    #[test]
    fn the_shipped_store_is_dodo_with_its_own_checkout() {
        let c: LicenseConfig =
            serde_json::from_str(include_str!("../../../config/license.json")).unwrap();
        assert_eq!(c.provider, "dodo");
        let id = c.dodo.product_id.as_deref().unwrap_or("");
        assert!(id.starts_with("pdt_"), "product id: {id}");
        assert!(matches!(c.dodo.environment.as_str(), "test" | "live"));
        // The Buy button opens this product on Dodo's checkout, in the same
        // mode as the licence checks, and comes back to the thank-you page.
        let host = if c.dodo.environment == "test" {
            "https://test.checkout.dodopayments.com/buy/"
        } else {
            "https://checkout.dodopayments.com/buy/"
        };
        assert!(
            c.checkout_url.starts_with(&format!("{host}{id}")),
            "{}",
            c.checkout_url
        );
        assert!(
            c.checkout_url
                .contains("redirect_url=https%3A%2F%2Fstriderwm.vercel.app%2Fthanks%2F")
        );
    }
}
