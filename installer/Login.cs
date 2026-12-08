using System;
using System.Windows.Forms;
using System.Drawing;
using System.IO;
using System.Diagnostics;
using System.Text;

partial class Desktop {
    string sessionPassword;
    string Access(string mode,string current,string next) {
        var info=Info("access.mjs "+mode);
        info.EnvironmentVariables.Remove("AB_UNLOCK");
        info.RedirectStandardInput=true;
        info.RedirectStandardOutput=true;
        info.RedirectStandardError=true;
        info.StandardErrorEncoding=Encoding.UTF8;
        using(var proc=Process.Start(info)){
            if(mode!="status"){
                proc.StandardInput.WriteLine(Convert.ToBase64String(Encoding.UTF8.GetBytes(current??"")));
                proc.StandardInput.WriteLine(Convert.ToBase64String(Encoding.UTF8.GetBytes(next??"")));
            }
            proc.StandardInput.Close();
            string result=proc.StandardOutput.ReadToEnd().Trim();
            string error=proc.StandardError.ReadToEnd().Trim();
            proc.WaitForExit();
            if(proc.ExitCode!=0)throw new Exception(error);
            return result;
        }
    }
    TextBox Secret(Control parent,string label,int top){
        var caption=new Label {Text=label,AutoSize=true,Left=18,Top=top};
        var field=new TextBox {UseSystemPasswordChar=true,Left=18,Top=top+24,Width=330,MaxLength=256};
        parent.Controls.Add(caption);parent.Controls.Add(field);return field;
    }
    bool SignIn(bool change){
        bool create=Access("status",null,null)=="NEW";
        bool set=create || change;
        using(var prompt=new Form()){
            prompt.Text=create?"Créer l’accès administrateur":change?"Mon profil – Mot de passe":"AB Trottinettes 16 – Connexion";
            prompt.Font=Font;prompt.FormBorderStyle=FormBorderStyle.FixedDialog;
            prompt.StartPosition=FormStartPosition.CenterScreen;prompt.MaximizeBox=false;prompt.MinimizeBox=false;
            prompt.BackColor=Color.White;
            var heading=new Label {Text="AB Trottinettes 16",Font=new Font("Segoe UI",17,FontStyle.Bold),ForeColor=Color.FromArgb(17,94,87),AutoSize=true,Left=18,Top=16};
            prompt.Controls.Add(heading);
            TextBox current=null,next=null,confirm=null;int pos=66;
            if(!create){current=Secret(prompt,"Mot de passe administrateur",pos);pos+=64;}
            if(set){
                next=Secret(prompt,"Nouveau mot de passe (12 caractères minimum)",pos);pos+=64;
                confirm=Secret(prompt,"Confirmez le mot de passe",pos);pos+=64;
            }
            var submit=new Button {Text=set?"Enregistrer":"Ouvrir mon application",Left=18,Top=pos,Width=330,Height=38,BackColor=Color.FromArgb(17,94,87),ForeColor=Color.White,FlatStyle=FlatStyle.Flat};
            prompt.Controls.Add(submit);prompt.AcceptButton=submit;prompt.ClientSize=new Size(370,pos+65);
            submit.Click+=(sender,args)=>{
                try{
                    if(set && next.Text!=confirm.Text)throw new Exception("Les deux mots de passe sont différents.");
                    Access(create?"create":change?"change":"verify",current==null?null:current.Text,set?next.Text:null);
                    sessionPassword=set?next.Text:current.Text;
                    prompt.DialogResult=DialogResult.OK;
                }catch(Exception ex){MessageBox.Show(prompt,ex.Message,prompt.Text);}
            };
            return prompt.ShowDialog(this)==DialogResult.OK;
        }
    }
}
