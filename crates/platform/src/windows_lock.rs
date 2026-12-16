//! Screen-lock state via the WTS session info. The only file in the crate that uses `unsafe`.

use windows::Win32::System::RemoteDesktop::{
    WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTS_SESSIONSTATE_LOCK, WTSFreeMemory,
    WTSINFOEXW, WTSQuerySessionInformationW, WTSSessionInfoEx,
};
use windows::core::PWSTR;

pub(crate) fn is_locked() -> Option<bool> {
    let mut buffer = PWSTR::null();
    let mut bytes = 0u32;
    // SAFETY: on success WTS fills `buffer` with an allocation of `bytes` bytes that we
    // read once (size-checked, unaligned) and always release with WTSFreeMemory.
    unsafe {
        WTSQuerySessionInformationW(
            Some(WTS_CURRENT_SERVER_HANDLE),
            WTS_CURRENT_SESSION,
            WTSSessionInfoEx,
            &mut buffer,
            &mut bytes,
        )
        .ok()?;
        let info = (!buffer.is_null() && bytes as usize >= size_of::<WTSINFOEXW>())
            .then(|| buffer.0.cast::<WTSINFOEXW>().read_unaligned());
        WTSFreeMemory(buffer.0.cast());
        let info = info?;
        (info.Level == 1)
            .then_some(info.Data.WTSInfoExLevel1.SessionFlags == WTS_SESSIONSTATE_LOCK as i32)
    }
}
