//! Licensing: a seven-day trial followed by a one-time licence.
//!
//! - The store (Dodo Payments, or a mock for testing) and its product id
//!   live in `config/license.json`, compiled in.
//! - State is kept in `license.json` next to the settings, signed with an
//!   per-PC HMAC. Signed trial timestamps also live in the registry and
//!   local app data.
//! - Turning the clock back doesn't extend the trial: time never goes below
//!   the last time Strider saw.
//! - A licence is re-checked online once a day; offline, it keeps working
//!   for [`GRACE_DAYS`] since the last successful check.
//!
//! Local checks cannot enforce a durable first-run date after a full device wipe.

use std::path::PathBuf;

use hmac::{Hmac, KeyInit, Mac};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::Sha256;
use strider_platform::{net, registry};

pub const TRIAL_DAYS: i64 = 7;
/// An active licence works offline this long after its last successful check.
pub(crate) const GRACE_DAYS: i64 = 7;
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
            provider: "unavailable".into(),
            dodo: DodoConfig::default(),
            // The website (never a domain Strider doesn't own).
            checkout_url: "https://striderwm.vercel.app/".into(),
            price: "$12".into(),
            launch_price: "$12".into(),
            launch_note: "One-time payment for one PC".into(),
        }
    }
}

impl LicenseConfig {
    /// The compiled-in config. Invalid configurations cannot activate licences.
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
        cfg!(debug_assertions) && self.provider == "mock"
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
    #[serde(rename_all = "camelCase")]
    Trial { days_left: i64 },
    /// No active licence.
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
    if tampered || now.saturating_add(300) < rec.last_seen {
        return LicenseState::Expired;
    }
    let now = now.max(rec.last_seen);
    if let Some(key) = rec.key.as_deref().filter(|_| !rec.revoked) {
        let hint = key_hint(key);
        let checked = rec.validated_at.unwrap_or(0);
        let left = GRACE_DAYS * DAY - (now - checked);
        return if left > 0 && rec.instance_id.as_deref().is_some_and(valid_instance) {
            LicenseState::Licensed {
                key_hint: hint,
                offline_days_left: (left + DAY - 1) / DAY,
            }
        } else {
            LicenseState::CheckOverdue { key_hint: hint }
        };
    }
    let remaining = rec
        .trial_start
        .saturating_add(TRIAL_DAYS * DAY)
        .saturating_sub(now);
    if !rec.revoked && rec.trial_start > 0 && remaining > 0 {
        LicenseState::Trial {
            days_left: (remaining + DAY - 1) / DAY,
        }
    } else {
        LicenseState::Expired
    }
}

fn valid_instance(id: &str) -> bool {
    id.strip_prefix("lki_").is_some_and(|suffix| {
        !suffix.is_empty()
            && suffix
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'_')
    })
}

fn signing_key() -> Option<&'static [u8]> {
    use std::sync::OnceLock;
    static KEY: OnceLock<Option<Vec<u8>>> = OnceLock::new();
    KEY.get_or_init(|| {
        use sha2::Digest;
        let machine = registry::machine_guid()?;
        let hardware = "StriderWindows";
        Some(Sha256::digest(format!("{SALT}\0{machine}\0{hardware}").as_bytes()).to_vec())
    })
    .as_deref()
}

// Read previous customers' hardware-bound signatures once, then migrate to the
// stable Windows installation ID so a disk upgrade cannot invalidate a licence.
fn legacy_sign(data: &str) -> Option<String> {
    use sha2::Digest;
    static LEGACY: std::sync::OnceLock<Option<Vec<u8>>> = std::sync::OnceLock::new();
    let key = LEGACY.get_or_init(|| {
        let machine = registry::machine_guid()?;
        let hardware = registry::hardware_identifiers()?;
        Some(Sha256::digest(format!("{SALT}\0{machine}\0{hardware}").as_bytes()).to_vec())
    }).as_deref()?;
    sign_with(key, data)
}

fn sign_with(key: &[u8], data: &str) -> Option<String> {
    let mut mac = Hmac::<Sha256>::new_from_slice(key).ok()?;
    mac.update(data.as_bytes());
    Some(
        mac.finalize()
            .into_bytes()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect(),
    )
}

fn sign(data: &str) -> Option<String> {
    sign_with(signing_key()?, data)
}

fn read_marker(raw: Option<&str>) -> Option<(i64, i64)> {
    let (body, signature) = raw?.split_once('.')?;
    if sign(&format!("trial:{body}"))?.as_str() != signature && legacy_sign(&format!("trial:{body}")).as_deref() != Some(signature) {
        return None;
    }
    let (start, last_seen) = body.split_once(':')?;
    Some((start.parse().ok()?, last_seen.parse().ok()?))
}

fn read_legacy_marker(raw: Option<&str>) -> Option<(i64, i64)> {
    let (start, signature) = raw?.split_once('.')?;
    let key = format!("{SALT}{}", registry::machine_guid()?);
    if sign_with(key.as_bytes(), &format!("ts:{start}"))?.as_str() != signature {
        return None;
    }
    let start = start.parse().ok()?;
    Some((start, start))
}

fn marker_path() -> PathBuf {
    #[cfg(debug_assertions)]
    if std::env::var_os("STRIDER_HOME").is_some() {
        return path().with_file_name("trial.dat");
    }
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            path()
                .parent()
                .unwrap_or(std::path::Path::new("."))
                .to_owned()
        })
        .join("Strider")
        .join("trial.dat")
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

fn first_start(created:Option<i64>, installed:i64)->i64 {
    created.filter(|t| *t>0 && *t<=installed).unwrap_or(installed)
}

impl License {
    /// Load (or start a trial). Never fails: a broken file counts as
    /// tampered, a missing one falls back to the registry copy.
    pub fn load() -> License { Self::load_at(None) }

    // Invoked by setup before the first interactive launch. Never grant a
    // fresh trial when any signed state is already present.
    pub fn register_install(source:&std::path::Path) {
        let created = source.metadata().ok().and_then(|m|m.created().ok())
            .and_then(|t|t.duration_since(std::time::UNIX_EPOCH).ok())
            .and_then(|t|i64::try_from(t.as_secs()).ok());
        Self::load_at(created);
    }

    fn load_at(created:Option<i64>) -> License {
        let config = LicenseConfig::current();
        let t = now();
        let from_file = match std::fs::read_to_string(path()) {
            Ok(text) => serde_json::from_str::<Envelope>(&text)
                .ok()
                .and_then(|env| {
                    let expected = sign(&env.data)?;
                    if expected != env.sig && legacy_sign(&env.data).as_ref() != Some(&env.sig) {
                        let key = format!("{SALT}{}", registry::machine_guid()?);
                        if sign_with(key.as_bytes(), &env.data)? != env.sig {
                            return None;
                        }
                    }
                    serde_json::from_str::<Record>(&env.data).ok()
                })
                .map(|rec| (rec, false))
                .or(Some((Record::default(), true))),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => None,
            Err(_) => Some((Record::default(), true)),
        };
        let registry = registry::read_user(reg_name());
        let marker =
            read_marker(registry.as_deref()).or_else(|| read_legacy_marker(registry.as_deref()));
        let backup = std::fs::read_to_string(marker_path()).ok();
        let backup_marker = read_marker(backup.as_deref());
        let (mut rec, mut tampered) = from_file.unwrap_or_else(|| {
            (
                Record {
                    trial_start: first_start(created,t),
                    last_seen: t,
                    ..Record::default()
                },
                false,
            )
        });
        tampered |= signing_key().is_none()
            || (registry.is_some() && marker.is_none())
            || (backup.is_some() && backup_marker.is_none());
        for (start, last_seen) in marker.into_iter().chain(backup_marker) {
            if rec.trial_start == 0 || start < rec.trial_start {
                rec.trial_start = start;
            }
            rec.last_seen = rec.last_seen.max(last_seen);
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
        if self.tampered {
            return;
        }
        let Ok(data) = serde_json::to_string(&self.rec) else {
            return;
        };
        let env = Envelope {
            sig: match sign(&data) {
                Some(signature) => signature,
                None => return,
            },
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
        let marker = format!("{}:{}", self.rec.trial_start, self.rec.last_seen);
        if let Some(signature) = sign(&format!("trial:{marker}")) {
            let signed = format!("{marker}.{signature}");
            registry::write_user(reg_name(), &signed);
            let backup = marker_path();
            if let Some(dir) = backup.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            let temporary = backup.with_extension("tmp");
            if std::fs::write(&temporary, signed).is_ok() {
                let _ = std::fs::rename(temporary, backup);
            }
        }
    }

    /// Activate `key` on this PC.
    pub fn activate(&mut self, key: &str) -> Result<LicenseState, String> {
        if signing_key().is_none() {
            return Err("Strider could not identify this PC. Contact support.".into());
        }
        let key = key.trim();
        if !(8..=128).contains(&key.len()) || !key.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_') {
            return Err("That doesn't look like a licence key. Check it and try again.".into());
        }
        let name = String::from("Strider for Windows");
        let instance = provider_activate(&self.config, key, &name).map_err(|e| e.message())?;
        if self.tampered {
            self.rec.trial_start = now().saturating_sub(TRIAL_DAYS * DAY);
            self.rec.last_seen = now();
        }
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
        if self.tampered || self.rec.revoked {
            return false;
        }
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

/// The provider named by the compiled configuration.
pub(crate) fn provider(cfg: &LicenseConfig) -> Box<dyn Provider> {
    match cfg.provider.as_str() {
        "dodo"
            if cfg
                .dodo
                .product_id
                .as_deref()
                .is_some_and(|id| id.starts_with("pdt_")) =>
        {
            Box::new(Dodo {
                host: if cfg.dodo.environment == "test" {
                    "test.dodopayments.com"
                } else {
                    "live.dodopayments.com"
                },
                product_id: cfg.dodo.product_id.clone(),
            })
        }
        #[cfg(debug_assertions)]
        "mock" => Box::new(Mock),
        _ => Box::new(Unavailable),
    }
}

struct Unavailable;

impl Provider for Unavailable {
    fn activate(&self, _: &str, _: &str) -> Result<String, CallError> {
        Err(CallError::Rejected(
            "The licence provider is not configured.".into(),
        ))
    }

    fn validate(&self, _: &str, _: Option<&str>) -> Result<bool, CallError> {
        Ok(false)
    }

    fn deactivate(&self, _: &str, _: &str) -> Result<(), CallError> {
        Err(CallError::Rejected(
            "The licence provider is not configured.".into(),
        ))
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
    #[cfg(debug_assertions)]
    {
        std::env::var_os("STRIDER_LICENSE_OFFLINE").is_some()
    }
    #[cfg(not(debug_assertions))]
    false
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
    v["id"]
        .as_str()
        .filter(|id| valid_instance(id))
        .map(str::to_string)
        .ok_or_else(|| {
            CallError::Rejected("The licence server's reply was missing the activation.".into())
        })
}

/// Read Dodo's reply to `POST /licenses/validate`.
fn dodo_valid(status: u16, v: &Value) -> Result<bool, CallError> {
    if (200..300).contains(&status) {
        v["valid"].as_bool().ok_or(CallError::Offline)
    } else if matches!(status, 403 | 404) {
        Ok(false)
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
        let Some(instance) = instance.filter(|id| valid_instance(id)) else {
            return Ok(false);
        };
        let body = serde_json::json!({ "license_key": key, "license_key_instance_id": instance });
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
#[cfg(any(debug_assertions, test))]
struct Mock;

#[cfg(any(debug_assertions, test))]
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

#[cfg(any(debug_assertions, test))]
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
    fn delayed_setup_counts_elapsed_time() {
        let mut r=rec();
        r.trial_start=first_start(Some(T0),T0+5*DAY);
        assert_eq!(evaluate(&r,T0+5*DAY,false),LicenseState::Trial{days_left:2});
        assert!(!evaluate(&r,T0+7*DAY,false).allows_tiling());
        assert_eq!(first_start(None,T0),T0);
        assert_eq!(first_start(Some(T0+DAY),T0),T0);
        assert_eq!(first_start(Some(0),T0),T0);
    }

    #[test]
    fn trial_locks_at_exactly_seven_days() {
        assert_eq!(
            evaluate(&rec(), T0, false),
            LicenseState::Trial { days_left: 7 }
        );
        assert!(evaluate(&rec(), T0 + 7 * DAY - 1, false).allows_tiling());
        assert!(!evaluate(&rec(), T0 + 7 * DAY, false).allows_tiling());
    }

    #[test]
    fn rolling_back_the_clock_does_not_unlock_tiling() {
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
        r.instance_id = Some("lki_test".into());
        r.validated_at = Some(T0 + 20 * DAY);
        let s = evaluate(&r, T0 + 21 * DAY, false);
        assert_eq!(
            s,
            LicenseState::Licensed {
                key_hint: "•••• WXYZ".into(),
                offline_days_left: 6
            }
        );
        assert!(s.allows_tiling());
        assert!(evaluate(&r,T0+27*DAY-1,false).allows_tiling());
        let late = evaluate(&r, T0 + 27 * DAY, false);
        assert_eq!(
            late,
            LicenseState::CheckOverdue {
                key_hint: "•••• WXYZ".into()
            }
        );
        assert!(!late.allows_tiling());
    }

    #[test]
    fn a_revoked_key_cannot_tile() {
        let mut r = rec();
        r.key = Some("ABCD-EFGH-IJKL-WXYZ".into());
        r.revoked = true;
        assert_eq!(evaluate(&r, T0, false), LicenseState::Expired);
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
        // A broken 200 response is not an explicit revocation.
        assert!(dodo_valid(200, &Value::Null).is_err());
        assert!(dodo_valid(200, &serde_json::json!({"valid":"true"})).is_err());
    }
    #[test]
    fn key_hints_show_only_the_last_four() {
        assert_eq!(key_hint("ABCD-EFGH-IJKL-WXYZ"), "•••• WXYZ");
        assert_eq!(key_hint("AB"), "•••• AB");
    }

    #[test]
    fn the_compiled_in_config_parses() {
        let c = LicenseConfig::current();
        assert_eq!(c.price, "$12");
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
