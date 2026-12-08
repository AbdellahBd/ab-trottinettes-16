using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Security.Cryptography;

class Setup {
  static void Extract(string target) {
    Directory.CreateDirectory(target);
    string root=Path.GetFullPath(target).TrimEnd(Path.DirectorySeparatorChar)+Path.DirectorySeparatorChar;
    using(Stream stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Payload"))
    using(ZipArchive zip=new ZipArchive(stream,ZipArchiveMode.Read)) {
      foreach(ZipArchiveEntry entry in zip.Entries) {
        string path=Path.GetFullPath(Path.Combine(root,entry.FullName));
        if(!path.StartsWith(root,StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Archive invalide.");
        if(String.IsNullOrEmpty(entry.Name)){Directory.CreateDirectory(path);continue;}
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        // Avoid replacing unchanged runtime/launcher files during a normal update.
        if(File.Exists(path) && new FileInfo(path).Length==entry.Length) {
          using(var sha=SHA256.Create()) {
            byte[] existing; byte[] incoming;
            using(var f=File.OpenRead(path)) existing=sha.ComputeHash(f);
            using(var f=entry.Open()) incoming=sha.ComputeHash(f);
            if(Convert.ToBase64String(existing)==Convert.ToBase64String(incoming)) continue;
          }
        }
        string temporary=path+".ab-update-"+Guid.NewGuid().ToString("N")+".tmp";
        try {
          entry.ExtractToFile(temporary,false);
          if(File.Exists(path)) File.Replace(temporary,path,null);
          else File.Move(temporary,path);
        } finally { if(File.Exists(temporary)) File.Delete(temporary); }
      }
    }
  }
  static void Shortcut(string link,string target,string working) {
    Type shellType=Type.GetTypeFromProgID("WScript.Shell");
    dynamic shell=Activator.CreateInstance(shellType);
    dynamic shortcut=shell.CreateShortcut(link);
    shortcut.TargetPath=target;
    shortcut.WorkingDirectory=working;
    shortcut.Description="AB Trottinettes 16 Pro";
    shortcut.Save();
    Marshal.FinalReleaseComObject(shortcut);
    Marshal.FinalReleaseComObject(shell);
  }
  [STAThread] static int Main(string[] args) {
    try {
      if(args.Length==2 && args[0]=="--extract-test"){Extract(args[1]);return 0;}
      if(!Environment.Is64BitOperatingSystem) throw new Exception("Windows 64 bits est requis.");
      string target=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AB Trottinettes 16 Pro");
      
      if(MessageBox.Show("Installer AB Trottinettes 16 Pro dans votre compte Windows ?\n\nLes données existantes seront conservées.","AB Trottinettes 16 Pro",MessageBoxButtons.OKCancel,MessageBoxIcon.Information)!=DialogResult.OK)return 0;
      {
        foreach(Process p in Process.GetProcessesByName("node")) {
          try {if(String.Equals(p.MainModule.FileName,Path.Combine(target,"runtime","node.exe"),StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException("Fermez le logiciel avant de mettre à jour.");}
          catch(System.ComponentModel.Win32Exception){} finally{p.Dispose();}
        }
      }
      Extract(target);
      string launcher=Path.Combine(target,"AB-Gestion.exe");
      Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"AB Trottinettes 16 Pro.lnk"),launcher,target);
      string programs=Environment.GetFolderPath(Environment.SpecialFolder.Programs);
      Shortcut(Path.Combine(programs,"AB Trottinettes 16 Pro.lnk"),launcher,target);
      if(MessageBox.Show("Installation terminée. Ouvrir le logiciel maintenant ?","AB Trottinettes 16 Pro",MessageBoxButtons.YesNo,MessageBoxIcon.Information)==DialogResult.Yes)
        Process.Start(new ProcessStartInfo(launcher){WorkingDirectory=target,UseShellExecute=true});
      return 0;
    }catch(Exception e){if(args.Length==2 && args[0]=="--extract-test"){Console.Error.WriteLine(e.Message);return 1;}MessageBox.Show(e.Message,"Installation impossible",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
  }
}
