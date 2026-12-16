//! Minimal HTTPS for licence checks, using Windows' own WinHTTP (system
//! proxy settings, system certificate store, no TLS library to ship).

use std::ffi::c_void;

use windows::Win32::Networking::WinHttp::{
    INTERNET_DEFAULT_HTTPS_PORT, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_DISABLE_REDIRECTS,
    WINHTTP_FLAG_SECURE, WINHTTP_OPTION_DISABLE_FEATURE, WINHTTP_QUERY_FLAG_NUMBER,
    WINHTTP_QUERY_STATUS_CODE, WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
    WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse, WinHttpSendRequest,
    WinHttpSetOption, WinHttpSetTimeouts,
};
use windows::core::{HSTRING, PCWSTR};

/// Closes a WinHTTP handle when dropped.
struct Handle(*mut c_void);

impl Drop for Handle {
    fn drop(&mut self) {
        if !self.0.is_null() {
            // SAFETY: a handle WinHTTP gave us, closed once.
            let _ = unsafe { WinHttpCloseHandle(self.0) };
        }
    }
}

/// POST `body` (already encoded as `content_type`) to
/// `https://{host}{path}`. Returns the HTTP status and the response body.
/// Errors are plain sentences ("couldn't reach the licence server ...").
pub fn post(
    host: &str,
    path: &str,
    content_type: &str,
    body: &str,
    timeout_ms: i32,
) -> Result<(u16, String), String> {
    let (status, out) = request(host, path, content_type, body, timeout_ms, 1 << 20, "POST")?;
    Ok((status, String::from_utf8(out).map_err(|_| "Invalid licence response.")?))
}

/// No redirects, cross-host requests, user-provided URLs or unbounded response bodies.
pub fn update_bytes(path: &str, limit: usize) -> Result<Vec<u8>, String> {
    let (code, data) = request("striderwm.vercel.app", path, "", "", 15000, limit, "GET")?;
    if code != 200 { return Err(format!("Update service returned HTTP {code}.")); }
    Ok(data)
}

fn request(host: &str, path: &str, content_type: &str, body: &str, timeout_ms: i32, limit: usize, method: &str)
    -> Result<(u16, Vec<u8>), String> {
    let offline = || "Could not reach the server. Check your connection.".to_string();
    // SAFETY: WinHTTP calls on handles we own; every handle is closed by
    // `Handle`; buffers outlive the calls that use them.
    unsafe {
        let agent = HSTRING::from("Strider/1");
        let session = Handle(WinHttpOpen(
            PCWSTR(agent.as_ptr()),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        ));
        if session.0.is_null() {
            return Err(offline());
        }
        let _ = WinHttpSetTimeouts(session.0, timeout_ms, timeout_ms, timeout_ms, timeout_ms);
        let h = HSTRING::from(host);
        let connect = Handle(WinHttpConnect(
            session.0,
            PCWSTR(h.as_ptr()),
            INTERNET_DEFAULT_HTTPS_PORT,
            0,
        ));
        if connect.0.is_null() {
            return Err(offline());
        }
        let verb = HSTRING::from(method);
        let p = HSTRING::from(path);
        let request = Handle(WinHttpOpenRequest(
            connect.0,
            PCWSTR(verb.as_ptr()),
            PCWSTR(p.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            std::ptr::null(),
            WINHTTP_FLAG_SECURE,
        ));
        if request.0.is_null() {
            return Err(offline());
        }
        let disabled = WINHTTP_DISABLE_REDIRECTS;
        WinHttpSetOption(
            Some(request.0),
            WINHTTP_OPTION_DISABLE_FEATURE,
            Some(&disabled.to_ne_bytes()),
        )
        .map_err(|_| offline())?;
        let headers: Vec<u16> = if method == "GET" { "Accept: */*\r\nCache-Control: no-cache\r\n".encode_utf16().collect() } else {
            format!("Accept: application/json\r\nContent-Type: {content_type}\r\n")
                .encode_utf16()
                .collect() };
        let data = body.as_bytes();
        WinHttpSendRequest(
            request.0,
            Some(&headers),
            (!data.is_empty()).then_some(data.as_ptr() as *const c_void),
            data.len() as u32,
            data.len() as u32,
            0,
        )
        .map_err(|_| offline())?;
        WinHttpReceiveResponse(request.0, std::ptr::null_mut()).map_err(|_| offline())?;
        let mut status: u32 = 0;
        let mut len = 4u32;
        let mut index = 0u32;
        WinHttpQueryHeaders(
            request.0,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            PCWSTR::null(),
            Some(&mut status as *mut u32 as *mut c_void),
            &mut len,
            &mut index,
        )
        .map_err(|_| offline())?;
        let mut out = Vec::new();
        let mut buf = [0u8; 8192];
        loop {
            let mut read = 0u32;
            WinHttpReadData(
                request.0,
                buf.as_mut_ptr() as *mut c_void,
                buf.len() as u32,
                &mut read,
            )
            .map_err(|_| offline())?;
            if read == 0 {
                break;
            }
            out.extend_from_slice(&buf[..read as usize]);
            if out.len() > limit {
                return Err("The response was too large.".into());
            }
        }
        Ok((status as u16, out))
    }
}

/// Percent-encode a form value.
pub fn form_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn form_values_are_escaped() {
        assert_eq!(form_escape("ABC-123"), "ABC-123");
        assert_eq!(form_escape("my pc & co"), "my+pc+%26+co");
        assert_eq!(form_escape("é"), "%C3%A9");
    }
}

/// Import only an RSA-3072 public modulus, fixed exponent 65537. CNG verifies
/// the PKCS#1 v1.5 SHA-256 signature, matching RSACryptoServiceProvider.
pub fn verify_update(modulus: &[u8], digest: &[u8], signature: &[u8]) -> bool {
    if modulus.len() != 384 || digest.len() != 32 || signature.len() != 384 { return false; }
    use windows::core::w;
    type Handle = *mut c_void;
    #[link(name="bcrypt")]
    unsafe extern "system" {
        fn BCryptOpenAlgorithmProvider(out:*mut Handle, alg:*const u16, implementation:*const u16, flags:u32)->i32;
        fn BCryptImportKeyPair(alg:Handle, import:Handle, kind:*const u16, out:*mut Handle, data:*const u8, size:u32, flags:u32)->i32;
        fn BCryptVerifySignature(key:Handle, padding:*const *const u16, hash:*const u8, hash_len:u32, sig:*const u8, sig_len:u32, flags:u32)->i32;
        fn BCryptDestroyKey(key:Handle)->i32;
        fn BCryptCloseAlgorithmProvider(alg:Handle, flags:u32)->i32;
    }
    let mut blob = Vec::new();
    for word in [0x31415352u32,3072,3,384,0,0] { blob.extend(word.to_le_bytes()); }
    blob.extend([1,0,1]);
    blob.extend(modulus);
    let mut alg = std::ptr::null_mut();
    let mut key = std::ptr::null_mut();
    // SAFETY: all data lives through the synchronous calls. BCRYPT_PKCS1_PADDING_INFO
    // is one LPCWSTR. Every successfully opened handle is closed here.
    unsafe {
        if BCryptOpenAlgorithmProvider(&mut alg,w!("RSA").as_ptr(),std::ptr::null(),0) != 0 { return false; }
        let loaded = BCryptImportKeyPair(alg,std::ptr::null_mut(),w!("RSAPUBLICBLOB").as_ptr(),
            &mut key,blob.as_ptr(),blob.len() as u32,0) == 0;
        let ok = loaded && BCryptVerifySignature(key,&w!("SHA256").as_ptr(),digest.as_ptr(),32,
            signature.as_ptr(),384,2) == 0;
        if loaded { BCryptDestroyKey(key); }
        BCryptCloseAlgorithmProvider(alg,0);
        ok
    }
}
