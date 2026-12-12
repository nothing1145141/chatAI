; 自定义安装脚本：快捷方式附带 --no-sandbox，
; 以兼容启用了 Code Integrity 策略、无法初始化 Chromium 沙箱的 Windows 环境。
!macro customInstall
  CreateShortCut "$DESKTOP\Aurora Chat.lnk" "$INSTDIR\Aurora Chat.exe" "--no-sandbox"
  CreateShortCut "$SMPROGRAMS\Aurora Chat.lnk" "$INSTDIR\Aurora Chat.exe" "--no-sandbox"
!macroend

!macro customUnInstall
  Delete "$DESKTOP\Aurora Chat.lnk"
  Delete "$SMPROGRAMS\Aurora Chat.lnk"
!macroend
