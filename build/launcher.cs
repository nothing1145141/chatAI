using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

// 便携版启动器：以 --no-sandbox 启动真正的 Electron 主体。
// 部分 Windows 环境（启用 Code Integrity / 受限令牌）无法初始化 Chromium 沙箱，
// 直接双击主程序会静默退出，通过启动器绕开即可正常运行。
internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string core = Path.Combine(dir, "AuroraChatCore.exe");

        if (!File.Exists(core))
        {
            MessageBox.Show("未找到 AuroraChatCore.exe，请重新解压完整压缩包。", "Aurora Chat",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        var startInfo = new ProcessStartInfo(core);
        startInfo.Arguments = "--no-sandbox " + string.Join(" ", args);
        startInfo.WorkingDirectory = dir;
        startInfo.UseShellExecute = false;

        try
        {
            Process.Start(startInfo);
        }
        catch (Exception error)
        {
            MessageBox.Show("启动失败：" + error.Message, "Aurora Chat",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
