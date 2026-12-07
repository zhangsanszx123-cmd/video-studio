using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class Launcher {
  [STAThread] static int Main(string[] args) {
    try {
      string root = AppDomain.CurrentDomain.BaseDirectory;
      string option = args.Length > 0 && (args[0] == "--stop" || args[0] == "--help" || args[0] == "--settings") ? args[0] : "";
      var start = new ProcessStartInfo(Path.Combine(root, "runtime", "node.exe"), "\"" + Path.Combine(root, "start.mjs") + "\" " + option);
      start.WorkingDirectory = root;
      start.UseShellExecute = false;
      start.CreateNoWindow = true;
      using (var process = Process.Start(start)) {
        process.WaitForExit();
        if (process.ExitCode != 0) MessageBox.Show("映刻未能完成启动或退出。\n请查看用户数据目录中的 launcher.log。\n如果正在渲染，请等待完成后再退出。", "映刻", MessageBoxButtons.OK, MessageBoxIcon.Information);
        return process.ExitCode;
      }
    } catch (Exception) {
      MessageBox.Show("无法启动映刻，请重新安装并确认程序文件完整。", "映刻", MessageBoxButtons.OK, MessageBoxIcon.Error);
      return 1;
    }
  }
}
