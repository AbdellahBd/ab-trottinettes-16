using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using System.Drawing;
using System.Threading;

partial class Desktop : Form {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AB Trottinettes 16","Donnees");
    Process server;
    string link;
    Label status = new Label();
    FlowLayoutPanel actions = new FlowLayoutPanel();
    bool closing;
    Button restart;
    Desktop() {
        Text="AB Trottinettes 16 Pro";
        Font=new Font("Segoe UI",10);
        ClientSize=new Size(560,260);
        Opacity=0;
        StartPosition=FormStartPosition.CenterScreen;
        status.SetBounds(18,16,520,60);
        Controls.Add(status);
        actions.SetBounds(15,82,530,165);
        Controls.Add(actions);
        Add("Ouvrir la gestion",Open);
        restart=new Button {Text="Redémarrer le service",AutoSize=true};restart.Click+=(s,e)=>{try{StopServer();StartServer();}catch(Exception ex){status.Text=ex.Message;actions.Enabled=true;}};actions.Controls.Add(restart);
        Add("Exporter une copie",Export);
        Add("Restaurer une copie",Restore);
        Add("Mon profil • Mot de passe",()=>{if(SignIn(true)){StopServer();StartServer();}});
        Add("Verrouiller et fermer",()=>Close());
        actions.Enabled=false;
        Shown+=(s,e)=>{try{Opacity=0;if(SignIn(false)){Opacity=1;StartServer();}else Close();}catch(Exception ex){MessageBox.Show(ex.Message,Text);Close();}};
        Microsoft.Win32.SystemEvents.SessionSwitch+=OnSessionSwitch;
        FormClosing+=(s,e)=>{closing=true;Microsoft.Win32.SystemEvents.SessionSwitch-=OnSessionSwitch;StopServer();sessionPassword=null;};
    }
    void OnSessionSwitch(object sender, Microsoft.Win32.SessionSwitchEventArgs args){
        if(args.Reason==Microsoft.Win32.SessionSwitchReason.SessionLock && !closing && IsHandleCreated)BeginInvoke((Action)Close);
    }
    void Add(string title, Action action) {
        Button b=new Button {Text=title,AutoSize=true};
        b.Click+=(s,e)=>{try{action();}catch(Exception ex){MessageBox.Show(ex.Message,Text);}};
        actions.Controls.Add(b);
    }
    ProcessStartInfo Info(string args) {
        var info=new ProcessStartInfo(Path.Combine(root,"runtime","node.exe"),args){
            WorkingDirectory=root, UseShellExecute=false, CreateNoWindow=true};
        info.EnvironmentVariables["AB_DATA"]=data;
        if(sessionPassword!=null)info.EnvironmentVariables["AB_UNLOCK"]=sessionPassword;
        return info;
    }
    void StartServer() {
        actions.Enabled=false;
        status.Text="Ouverture du magasin…";
        var info=Info("local.mjs");
        info.EnvironmentVariables["AB_DESKTOP"]="1";
        info.RedirectStandardOutput=true;
        info.RedirectStandardError=true;
        info.RedirectStandardInput=true;
        var p=new Process {StartInfo=info,EnableRaisingEvents=true};
        server=p;
        p.ErrorDataReceived+=(s,e)=>{if(e.Data!=null) {try{File.AppendAllText(Path.Combine(data,"demarrage.log"),e.Data+Environment.NewLine);}catch(IOException){}}};
        p.OutputDataReceived+=(s,e)=>{if(e.Data!=null && e.Data.StartsWith("READY ") && !closing) BeginInvoke((Action)(()=>{
            if(server!=p)return;
            link=e.Data.Substring(6); actions.Enabled=true; foreach(Control c in actions.Controls)c.Enabled=true; status.Text="Magasin ouvert · Les modifications sont enregistrées sur ce PC.";
            try{Open();}catch(Exception ex){MessageBox.Show(ex.Message,Text);}
        }));};
        p.Exited+=(s,e)=>{if(!closing && IsHandleCreated) BeginInvoke((Action)(()=>{if(server==p){actions.Enabled=true;foreach(Control c in actions.Controls)c.Enabled=(c==restart);status.Text="Service arrêté. Cliquez sur Redémarrer le service. Les données restent sur le PC.";}}));};
        Directory.CreateDirectory(data);
        p.Start();p.BeginErrorReadLine();p.BeginOutputReadLine();
    }
    void Open() {
        if(server==null||server.HasExited||String.IsNullOrEmpty(link)){StopServer();StartServer();return;}
        foreach(string folder in new[]{Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)}) {
            string edge=Path.Combine(folder,"Microsoft","Edge","Application","msedge.exe");
            if(!File.Exists(edge))continue;
            Process.Start(new ProcessStartInfo(edge,"--app=\""+link+"\" --user-data-dir=\""+Path.Combine(data,"Interface")+"\""){UseShellExecute=false});
            return;
        }
        throw new Exception("Microsoft Edge est nécessaire pour afficher la fenêtre de gestion.");
    }
    void StopServer() {
        var p=server; server=null;
        if(p==null)return;
        if(!p.HasExited){p.StandardInput.Close();if(!p.WaitForExit(6000)){p.Kill();p.WaitForExit();}}
        p.Dispose();
    }
    void CopyDatabase(string command,string file) {
        var i=Info("storage.mjs "+command+" \""+file+"\"");
        i.RedirectStandardError=true;
        using(var p=Process.Start(i)){string error=p.StandardError.ReadToEnd();p.WaitForExit();if(p.ExitCode!=0)throw new Exception("Opération impossible. "+error);}
    }
    void Export() {
        using(var dialog=new SaveFileDialog{Filter="Sauvegarde du magasin (*.sqlite)|*.sqlite",FileName="AB-magasin-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+".sqlite"}){
            if(dialog.ShowDialog()!=DialogResult.OK)return;
            CopyDatabase("export",dialog.FileName);
            MessageBox.Show("Copie enregistrée dans "+dialog.FileName,Text);
        }
    }
    void Restore() {
        using(var dialog=new OpenFileDialog{Filter="Sauvegarde du magasin (*.sqlite)|*.sqlite"}){
            if(dialog.ShowDialog()!=DialogResult.OK || MessageBox.Show("Remplacer les données actuelles par cette sauvegarde ? Une copie des données actuelles sera conservée.",Text,MessageBoxButtons.YesNo)!=DialogResult.Yes)return;
            StopServer();try{CopyDatabase("restore",dialog.FileName);}finally{StartServer();}
        }
    }
    [STAThread] static void Main(){
        using(var mutex=new Mutex(false,@"Local\ABTrottinettes16Gestion")){
            if(!mutex.WaitOne(0)){MessageBox.Show("La gestion est déjà ouverte dans la barre des tâches.");return;}
            Application.EnableVisualStyles();
            Application.Run(new Desktop());
        }
    }
}
