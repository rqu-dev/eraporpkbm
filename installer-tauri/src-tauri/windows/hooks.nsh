; NSIS hooks untuk eRapor PK Setup (Tauri v2)
; Tujuan: Jangan membuat shortcut Desktop untuk "eRapor PK Setup".
; Shortcut Desktop "eRapor PK" hanya dibuat oleh installer setelah
; seluruh proses pemasangan & build aplikasi selesai.

!macro NSIS_HOOK_POSTINSTALL
  Delete "$DESKTOP\${PRODUCTNAME}.lnk"
  Delete "$DESKTOP\eRapor PK Setup.lnk"
  Delete "$SMPROGRAMS\${PRODUCTNAME}\${PRODUCTNAME}.lnk"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  Delete "$DESKTOP\eRapor PK Setup.lnk"
!macroend
