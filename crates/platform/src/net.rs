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
    let offline = || "couldn't reach the licence server (are you offline?)".to_string();
    // SAFETY: WinHTTP calls on handles we own; every handle is closed by
    // `Handle`; buffers outlive the calls that use them.
    unsafe {
        let agent = HSTRING::from("Strider/2");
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
        let verb = HSTRING::from("POST");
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
        let headers: Vec<u16> =
            format!("Accept: application/json\r\nContent-Type: {content_type}\r\n")
                .encode_utf16()
                .collect();
        let data = body.as_bytes();
        WinHttpSendRequest(
            request.0,
            Some(&headers),
            Some(data.as_ptr() as *const c_void),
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
            if out.len() > 1 << 20 {
                return Err("The licence response was too large.".into());
            }
        }
        Ok((
            status as u16,
            String::from_utf8(out).map_err(|_| offline())?,
        ))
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
