// Lainecord installer
// Copyright (c) 2026 Lainecord contributors
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Built with the C# compiler that ships with Windows, so this only uses C# 5.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Microsoft.Win32;

[assembly: AssemblyTitle("Lainecord Setup")]
[assembly: AssemblyProduct("Lainecord")]

namespace Lainecord
{
    public enum State { Missing, Unmodified, OtherMod, Installed }

    public class Branch
    {
        public string Key, Name, Folder;
        public Branch(string key, string name, string folder) { Key = key; Name = name; Folder = folder; }

        public static readonly Branch[] All =
        {
            new Branch("stable", "Discord", "Discord"),
            new Branch("ptb", "Discord PTB", "DiscordPTB"),
            new Branch("canary", "Discord Canary", "DiscordCanary")
        };
    }

    /// <summary>Everything that touches files. Has no UI so it can be tested on its own.</summary>
    public static class Core
    {
        // Only used for testing against fake folders
        static readonly string TestRoot = Environment.GetEnvironmentVariable("LAINECORD_TEST_ROOT");
        public static bool IsTest { get { return !string.IsNullOrEmpty(TestRoot); } }

        static string Local { get { return IsTest ? Path.Combine(TestRoot, "Local") : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData); } }
        static string Roaming { get { return IsTest ? Path.Combine(TestRoot, "Roaming") : Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData); } }

        public static string AppDir { get { return Path.Combine(Roaming, "Lainecord", "app"); } }
        static string Patcher { get { return Path.Combine(AppDir, "patcher.js"); } }
        static string SetupCopy { get { return Path.Combine(AppDir, "LainecordSetup.exe"); } }

        const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Lainecord";
        const string PayloadPrefix = "payload.";
        const int MaxShimSize = 64 * 1024;

        public static string Version
        {
            get { var v = Assembly.GetExecutingAssembly().GetName().Version; return v.Major + "." + v.Minor + "." + v.Build; }
        }

        static string JsString(string s) { return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\""; }

        static Version ParseVersion(string folder)
        {
            Version v;
            return System.Version.TryParse(folder.Substring("app-".Length), out v) ? v : new Version(0, 0);
        }

        public static string FindResources(Branch b)
        {
            var root = Path.Combine(Local, b.Folder);
            if (!Directory.Exists(root)) return null;
            return Directory.GetDirectories(root, "app-*")
                .Where(d => File.Exists(Path.Combine(d, "resources", "app.asar")))
                .OrderBy(d => ParseVersion(Path.GetFileName(d)))
                .Select(d => Path.Combine(d, "resources"))
                .LastOrDefault();
        }

        /// <summary>The file a mod's loader points to, or null if this is not a loader</summary>
        static string ReadShimTarget(string asar)
        {
            if (!File.Exists(asar) || new FileInfo(asar).Length > MaxShimSize) return null;
            var match = Regex.Match(File.ReadAllText(asar, Encoding.UTF8), "require\\(\"((?:[^\"\\\\]|\\\\.)*)\"\\)");
            return match.Success ? match.Groups[1].Value.Replace("\\\\", "\\").Replace("\\\"", "\"") : null;
        }

        public static State GetState(Branch b)
        {
            var resources = FindResources(b);
            if (resources == null) return State.Missing;
            var target = ReadShimTarget(Path.Combine(resources, "app.asar"));
            if (target != null && string.Equals(target, Patcher, StringComparison.OrdinalIgnoreCase)) return State.Installed;
            return IsLoader(resources) && File.Exists(Path.Combine(resources, "_app.asar")) ? State.OtherMod : State.Unmodified;
        }

        // A Discord repair can put its own app.asar back next to an old _app.asar
        static bool IsLoader(string resources)
        {
            return new FileInfo(Path.Combine(resources, "app.asar")).Length <= MaxShimSize;
        }

        // Discord has to open even if Lainecord is damaged: first the version before the last update, then without it.
        // Once Discord itself was loaded, an error is its own
        const string Fallback =
            "catch(e){const p=require('path'),f=require('original-fs'),d=" + "DIR" + ",m=require.main;" +
            "if(globalThis.lainecordLoaded)throw e;m.filename=__filename;console.error('[Lainecord] Failed to load',e);let ok=false;" +
            "try{const o=f.readdirSync(d).filter(x=>x.endsWith('.old'));for(const x of o)f.renameSync(p.join(d,x),p.join(d,x.slice(0,-4)));" +
            "if(o.length){for(const k of Object.keys(require.cache))if(k.startsWith(d))delete require.cache[k];require(p.join(d,'patcher.js'));ok=true}}" +
            "catch(e2){if(globalThis.lainecordLoaded)throw e2;console.error(e2)}" +
            "if(!ok){const a=p.join(__dirname,'..','_app.asar');m.filename=p.join(a,require(p.join(a,'package.json')).main);" +
            "require('electron').app.setAppPath(a);require(m.filename)}}";

        static byte[] MakeShim()
        {
            var files = new[]
            {
                new KeyValuePair<string, byte[]>("index.js", Encoding.UTF8.GetBytes("try{require(" + JsString(Patcher) + ")}" + Fallback.Replace("DIR", JsString(AppDir)))),
                new KeyValuePair<string, byte[]>("package.json", Encoding.UTF8.GetBytes("{\"name\":\"discord\",\"main\":\"index.js\"}"))
            };

            var entries = new List<string>();
            var offset = 0;
            foreach (var f in files)
            {
                entries.Add(JsString(f.Key) + ":{\"size\":" + f.Value.Length + ",\"offset\":\"" + offset + "\"}");
                offset += f.Value.Length;
            }
            var json = Encoding.UTF8.GetBytes("{\"files\":{" + string.Join(",", entries) + "}}");
            var padded = (json.Length + 3) / 4 * 4;

            using (var stream = new MemoryStream())
            using (var w = new BinaryWriter(stream))
            {
                w.Write((uint)4);
                w.Write((uint)(padded + 8));
                w.Write((uint)(padded + 4));
                w.Write((uint)json.Length);
                w.Write(json);
                w.Write(new byte[padded - json.Length]);
                foreach (var f in files) w.Write(f.Value);
                w.Flush();
                return stream.ToArray();
            }
        }

        public static bool IsRunning(Branch b) { return !IsTest && GetProcesses(b).Length > 0; }

        static Process[] GetProcesses(Branch b) { return Process.GetProcessesByName(b.Folder); }

        public static void CloseDiscord(Branch b)
        {
            if (IsTest) return;
            foreach (var p in GetProcesses(b))
            {
                try { p.Kill(); p.WaitForExit(5000); }
                catch (InvalidOperationException) { } // already gone
            }
            // Files stay locked for a moment after the process is gone
            Thread.Sleep(600);
            if (IsRunning(b)) throw new IOException(b.Name + " could not be closed. Quit it from the system tray and try again.");
        }

        static void WritePayload()
        {
            Directory.CreateDirectory(AppDir);
            var assembly = Assembly.GetExecutingAssembly();
            var names = assembly.GetManifestResourceNames().Where(n => n.StartsWith(PayloadPrefix)).ToArray();
            if (!names.Contains(PayloadPrefix + "patcher.js")) throw new InvalidDataException("This installer is damaged. Please download it again.");

            foreach (var name in names)
            {
                var target = Path.Combine(AppDir, name.Substring(PayloadPrefix.Length));
                var temp = target + ".new";
                using (var source = assembly.GetManifestResourceStream(name))
                using (var file = File.Create(temp)) source.CopyTo(file);
                Replace(temp, target);
            }

            // Left over from other versions. A fresh install also starts with a clean slate
            foreach (var file in Directory.GetFiles(AppDir))
            {
                var name = Path.GetFileName(file);
                if (name != Path.GetFileName(SetupCopy) && !names.Contains(PayloadPrefix + name)) File.Delete(file);
            }
            File.Delete(Path.Combine(Roaming, "Lainecord", "boot.json"));

            var self = assembly.Location;
            if (!string.Equals(self, SetupCopy, StringComparison.OrdinalIgnoreCase)) File.Copy(self, SetupCopy, true);
        }

        static void Replace(string from, string to)
        {
            if (File.Exists(to)) File.Delete(to);
            File.Move(from, to);
        }

        public static void Install(Branch b)
        {
            var resources = FindResources(b);
            if (resources == null) throw new FileNotFoundException(b.Name + " was not found.");

            WritePayload();
            Register();

            var state = GetState(b);
            if (state == State.Installed)
            {
                // The files above were the update. The loader is in use while Discord is open, and an older one works too
                try { UpdateShim(resources); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
                return;
            }

            var app = Path.Combine(resources, "app.asar");
            var temp = Path.Combine(resources, "app.asar.lainecord");
            File.WriteAllBytes(temp, MakeShim());

            var backup = Path.Combine(resources, state == State.Unmodified ? "_app.asar" : "app.asar.previous-mod");
            if (File.Exists(backup)) File.Delete(backup);

            File.Move(app, backup);
            try
            {
                File.Move(temp, app);
            }
            catch
            {
                // Never leave Discord without an app.asar
                if (!File.Exists(app)) File.Move(backup, app);
                throw;
            }
        }

        static void UpdateShim(string resources)
        {
            var app = Path.Combine(resources, "app.asar");
            var shim = MakeShim();
            if (File.ReadAllBytes(app).SequenceEqual(shim)) return;
            var temp = Path.Combine(resources, "app.asar.lainecord");
            File.WriteAllBytes(temp, shim);
            try { File.Replace(temp, app, null); }
            finally { File.Delete(temp); }
        }

        public static void Uninstall(Branch b)
        {
            if (GetState(b) == State.Installed)
            {
                var resources = FindResources(b);
                var app = Path.Combine(resources, "app.asar");
                var original = Path.Combine(resources, "_app.asar");
                var previous = Path.Combine(resources, "app.asar.previous-mod");

                // Going back to a mod that was removed in the meantime would break Discord
                var previousTarget = ReadShimTarget(previous);
                var usePrevious = previousTarget != null && File.Exists(previousTarget) && File.Exists(original);
                var restore = usePrevious ? previous : original;
                if (!File.Exists(restore)) throw new FileNotFoundException("Discord's original files are missing. Please reinstall Discord.");

                var aside = Path.Combine(resources, "app.asar.lainecord");
                Replace(app, aside);
                try
                {
                    File.Move(restore, app);
                }
                catch
                {
                    if (!File.Exists(app)) File.Move(aside, app);
                    throw;
                }
                File.Delete(aside);
                if (!usePrevious && File.Exists(previous)) File.Delete(previous);
            }

            if (Branch.All.All(x => GetState(x) != State.Installed)) RemoveFiles();
        }

        // Settings stay, so that reinstalling picks up where it left off
        static void RemoveFiles()
        {
            Unregister();
            if (!Directory.Exists(AppDir)) return;
            foreach (var file in Directory.GetFiles(AppDir))
            {
                // The copy that is running right now can't delete itself
                try { File.Delete(file); }
                catch (UnauthorizedAccessException) { }
                catch (IOException) { }
            }
            try { Directory.Delete(AppDir); } catch (IOException) { }
        }

        static void Register()
        {
            if (IsTest) return;
            using (var key = Registry.CurrentUser.CreateSubKey(UninstallKey))
            {
                key.SetValue("DisplayName", "Lainecord");
                key.SetValue("DisplayVersion", Version);
                key.SetValue("Publisher", "Lainecord");
                key.SetValue("DisplayIcon", SetupCopy);
                key.SetValue("InstallLocation", AppDir);
                key.SetValue("UninstallString", "\"" + SetupCopy + "\"");
                key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            }
        }

        static void Unregister()
        {
            if (!IsTest) Registry.CurrentUser.DeleteSubKey(UninstallKey, false);
        }

        public static void Launch(Branch b)
        {
            if (IsTest) return;
            var update = Path.Combine(Local, b.Folder, "Update.exe");
            if (File.Exists(update)) Process.Start(new ProcessStartInfo(update, "--processStart " + b.Folder + ".exe") { UseShellExecute = false });
        }

        public static string ReadText(string name)
        {
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(PayloadPrefix + name))
            using (var r = new StreamReader(s, Encoding.UTF8)) return r.ReadToEnd();
        }
    }

    public static class Program
    {
        [STAThread]
        public static int Main(string[] args)
        {
            if (args.Length == 3 && args[0] == "--render") return UI.Render(args[1], args[2]);
            if (args.Length >= 1 && args[0] == "--cli") return Cli(args);

            bool isFirst;
            using (new Mutex(true, "LainecordSetup", out isFirst))
            {
                if (!isFirst) return 0;
                return UI.Run();
            }
        }

        // LainecordSetup --cli status | install <branch> | uninstall <branch>
        static int Cli(string[] args)
        {
            var log = Environment.GetEnvironmentVariable("LAINECORD_LOG");
            Action<string> print = text => { if (log != null) File.AppendAllText(log, text + Environment.NewLine); };
            try
            {
                if (args.Length == 2 && args[1] == "status")
                {
                    foreach (var b in Branch.All) print(b.Key + "=" + Core.GetState(b));
                    return 0;
                }
                var branch = args.Length == 3 ? Branch.All.FirstOrDefault(b => b.Key == args[2]) : null;
                if (branch == null) return 2;
                if (Core.IsRunning(branch) && !(args[1] == "install" && Core.GetState(branch) == State.Installed)) { print("running"); return 3; }
                if (args[1] == "install") Core.Install(branch);
                else if (args[1] == "uninstall") Core.Uninstall(branch);
                else return 2;
                print("ok");
                return 0;
            }
            catch (Exception e)
            {
                print("error: " + e.Message);
                return 1;
            }
        }
    }
}
