using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("WIRD (وِرد) – Quran Memorization & Revision")]
[assembly: AssemblyDescription("Self-contained serverless portable desktop application for WIRD Quran Memorization & Revision")]
[assembly: AssemblyProduct("WIRD")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace WirdStandalone
{
    static class Program
    {
        private static readonly Dictionary<string, byte[]> Assets = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);

        private static readonly Dictionary<string, string> MimeTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { ".html", "text/html; charset=utf-8" },
            { ".css",  "text/css; charset=utf-8" },
            { ".js",   "application/javascript; charset=utf-8" },
            { ".mjs",  "application/javascript; charset=utf-8" },
            { ".json", "application/json; charset=utf-8" },
            { ".svg",  "image/svg+xml" },
            { ".png",  "image/png" },
            { ".jpg",  "image/jpeg" },
            { ".jpeg", "image/jpeg" },
            { ".webp", "image/webp" },
            { ".ico",  "image/x-icon" },
            { ".woff2","font/woff2" }
        };

        private static HttpListener _listener;
        private static NotifyIcon _trayIcon;
        private static string _appDataDir;
        private static string _dataDir;
        private static string _backupFile;
        private static string _portFile;
        private static int _activePort = 8785;
        private static volatile bool _stopping = false;

        private static string AppUrl { get { return "http://localhost:" + _activePort + "/"; } }

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            _appDataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "WIRD");
            _dataDir = Path.Combine(_appDataDir, "data");
            _backupFile = Path.Combine(_dataDir, "wird-local-backup.json");
            _portFile = Path.Combine(_appDataDir, "active-port.txt");

            Directory.CreateDirectory(_dataDir);

            bool createdNew;
            using (Mutex mutex = new Mutex(true, "WIRD_Standalone_SingleInstance_v1", out createdNew))
            {
                if (!createdNew)
                {
                    int existingPort = ReadSavedPort();
                    _activePort = existingPort > 0 ? existingPort : 8785;
                    OpenWirdWindow(preferAppWindow: true);
                    return;
                }

                if (IsPortHealthy(8785))
                {
                    _activePort = 8785;
                    OpenWirdWindow(preferAppWindow: true);
                    return;
                }

                try
                {
                    LoadEmbeddedAssets();
                    StartEmbeddedServer();
                    File.WriteAllText(_portFile, _activePort.ToString(), Encoding.UTF8);
                }
                catch (Exception ex)
                {
                    MessageBox.Show(
                        "تعذّر تشغيل تطبيق وِرد (WIRD):\n" + ex.Message,
                        "WIRD – Startup Error",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }

                OpenWirdWindow(preferAppWindow: true);
                RunTrayHost();
            }
        }

        private static int ReadSavedPort()
        {
            try
            {
                if (File.Exists(_portFile))
                {
                    int p;
                    if (int.TryParse(File.ReadAllText(_portFile).Trim(), out p) && p >= 1024 && p <= 65535)
                        return p;
                }
            }
            catch { }
            return 8785;
        }

        private static bool IsPortHealthy(int port)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create("http://localhost:" + port + "/api/health");
                req.Method = "GET";
                req.Timeout = 500;
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                {
                    return res.StatusCode == HttpStatusCode.OK;
                }
            }
            catch { return false; }
        }

        private static void LoadEmbeddedAssets()
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream stream = asm.GetManifestResourceStream("wird-assets.zip"))
            {
                if (stream == null)
                    throw new InvalidOperationException("Embedded WIRD web assets bundle was not found inside WIRD.exe.");

                using (ZipArchive zip = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    foreach (ZipArchiveEntry entry in zip.Entries)
                    {
                        if (string.IsNullOrEmpty(entry.Name)) continue;
                        string key = entry.FullName.Replace('\\', '/').TrimStart('/');
                        using (Stream es = entry.Open())
                        using (MemoryStream ms = new MemoryStream())
                        {
                            es.CopyTo(ms);
                            Assets[key] = ms.ToArray();
                        }
                    }
                }
            }
        }

        private static void StartEmbeddedServer()
        {
            Exception lastEx = null;
            for (int port = 8785; port <= 8795; port++)
            {
                HttpListener candidate = new HttpListener();
                candidate.Prefixes.Add("http://localhost:" + port + "/");
                try
                {
                    candidate.Start();
                    _listener = candidate;
                    _activePort = port;
                    Thread serverThread = new Thread(ListenLoop) { IsBackground = true, Name = "WirdHttpLoop" };
                    serverThread.Start();
                    return;
                }
                catch (Exception ex)
                {
                    lastEx = ex;
                    try { candidate.Close(); } catch { }
                }
            }
            throw new InvalidOperationException("Could not bind a local port (8785-8795): " + (lastEx != null ? lastEx.Message : "Unknown error"));
        }

        private static void ListenLoop()
        {
            while (!_stopping && _listener != null && _listener.IsListening)
            {
                try
                {
                    HttpListenerContext ctx = _listener.GetContext();
                    ThreadPool.QueueUserWorkItem(_ => HandleRequest(ctx));
                }
                catch (HttpListenerException) { break; }
                catch (ObjectDisposedException) { break; }
                catch { }
            }
        }

        private static void HandleRequest(HttpListenerContext ctx)
        {
            HttpListenerRequest req = ctx.Request;
            HttpListenerResponse res = ctx.Response;
            try
            {
                string path = req.Url.AbsolutePath ?? "/";
                string method = req.HttpMethod ?? "GET";

                if (path.Equals("/api/health", StringComparison.OrdinalIgnoreCase) && method == "GET")
                {
                    SendJson(res, 200, "{\"status\":\"ok\",\"app\":\"WIRD\",\"mode\":\"standalone-desktop\"}");
                    return;
                }

                if (path.Equals("/api/local-backup", StringComparison.OrdinalIgnoreCase))
                {
                    if (method == "GET")
                    {
                        if (!File.Exists(_backupFile))
                        {
                            SendJson(res, 200, "{\"hasBackup\":false}");
                            return;
                        }
                        string saved = File.ReadAllText(_backupFile, Encoding.UTF8);
                        SendJson(res, 200, "{\"hasBackup\":true,\"backup\":" + saved + "}");
                        return;
                    }
                    if (method == "POST")
                    {
                        using (var reader = new StreamReader(req.InputStream, Encoding.UTF8))
                        {
                            string body = reader.ReadToEnd();
                            if (!string.IsNullOrWhiteSpace(body))
                            {
                                string tmp = _backupFile + ".tmp";
                                File.WriteAllText(tmp, body, Encoding.UTF8);
                                if (File.Exists(_backupFile)) File.Delete(_backupFile);
                                File.Move(tmp, _backupFile);
                            }
                        }
                        SendJson(res, 200, "{\"ok\":true}");
                        return;
                    }
                }

                string rel = (path == "/" || string.IsNullOrEmpty(path)) ? "index.html" : path.TrimStart('/');
                byte[] content;
                if (!Assets.TryGetValue(rel, out content))
                {
                    // SPA fallback to index.html for extensionless routes
                    if (!rel.Contains(".") && Assets.TryGetValue("index.html", out content))
                    {
                        rel = "index.html";
                    }
                    else
                    {
                        res.StatusCode = 404;
                        byte[] nf = Encoding.UTF8.GetBytes("404 Not Found");
                        res.ContentLength64 = nf.Length;
                        res.OutputStream.Write(nf, 0, nf.Length);
                        res.OutputStream.Close();
                        return;
                    }
                }

                string ext = Path.GetExtension(rel);
                string mime;
                res.ContentType = MimeTypes.TryGetValue(ext, out mime) ? mime : "application/octet-stream";
                res.Headers["Cache-Control"] = rel.StartsWith("data/", StringComparison.OrdinalIgnoreCase)
                    ? "public, max-age=86400"
                    : "no-cache";
                res.ContentLength64 = content.Length;
                res.OutputStream.Write(content, 0, content.Length);
                res.OutputStream.Close();
            }
            catch
            {
                try { res.StatusCode = 500; res.OutputStream.Close(); } catch { }
            }
        }

        private static void SendJson(HttpListenerResponse res, int statusCode, string rawJson)
        {
            res.StatusCode = statusCode;
            res.ContentType = "application/json; charset=utf-8";
            res.Headers["Cache-Control"] = "no-store";
            byte[] bytes = Encoding.UTF8.GetBytes(rawJson);
            res.ContentLength64 = bytes.Length;
            res.OutputStream.Write(bytes, 0, bytes.Length);
            res.OutputStream.Close();
        }

        private static string FindChromiumBrowser()
        {
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string[] candidates = new string[]
            {
                @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
                Path.Combine(localAppData, @"Google\Chrome\Application\chrome.exe"),
                @"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe",
                Path.Combine(localAppData, @"BraveSoftware\Brave-Browser\Application\brave.exe")
            };
            foreach (string p in candidates)
            {
                if (File.Exists(p)) return p;
            }
            return null;
        }

        private static void OpenWirdWindow(bool preferAppWindow)
        {
            try
            {
                if (preferAppWindow)
                {
                    string browser = FindChromiumBrowser();
                    if (!string.IsNullOrEmpty(browser))
                    {
                        Process.Start(new ProcessStartInfo
                        {
                            FileName = browser,
                            Arguments = "--app=" + AppUrl,
                            UseShellExecute = false
                        });
                        return;
                    }
                }
                Process.Start(new ProcessStartInfo { FileName = AppUrl, UseShellExecute = true });
            }
            catch
            {
                try { Process.Start(AppUrl); } catch { }
            }
        }

        private static void StopServer()
        {
            _stopping = true;
            try
            {
                if (_listener != null)
                {
                    _listener.Stop();
                    _listener.Close();
                    _listener = null;
                }
            }
            catch { }
        }

        private static void RunTrayHost()
        {
            Icon appIcon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location) ?? SystemIcons.Application;

            ContextMenuStrip menu = new ContextMenuStrip();

            ToolStripMenuItem openAppItem = new ToolStripMenuItem("فتح تطبيق وِرد (WIRD App)");
            openAppItem.Font = new Font(openAppItem.Font, FontStyle.Bold);
            openAppItem.Click += (s, e) => OpenWirdWindow(preferAppWindow: true);
            menu.Items.Add(openAppItem);

            ToolStripMenuItem openBrowserItem = new ToolStripMenuItem("فتح في المتصفح الافتراضي");
            openBrowserItem.Click += (s, e) => OpenWirdWindow(preferAppWindow: false);
            menu.Items.Add(openBrowserItem);

            menu.Items.Add(new ToolStripSeparator());

            ToolStripMenuItem openDataItem = new ToolStripMenuItem("فتح مجلد بيانات وِرد");
            openDataItem.Click += (s, e) =>
            {
                Directory.CreateDirectory(_dataDir);
                Process.Start("explorer.exe", _dataDir);
            };
            menu.Items.Add(openDataItem);

            menu.Items.Add(new ToolStripSeparator());

            ToolStripMenuItem exitItem = new ToolStripMenuItem("إغلاق وِرد (Exit)");
            exitItem.Click += (s, e) =>
            {
                _trayIcon.Visible = false;
                StopServer();
                Application.Exit();
            };
            menu.Items.Add(exitItem);

            _trayIcon = new NotifyIcon
            {
                Icon = appIcon,
                Text = "WIRD (وِرد) – مراجعة وحفظ القرآن الكريم",
                ContextMenuStrip = menu,
                Visible = true
            };

            _trayIcon.DoubleClick += (s, e) => OpenWirdWindow(preferAppWindow: true);
            _trayIcon.BalloonTipTitle = "وِرد — WIRD";
            _trayIcon.BalloonTipText = "تطبيق وِرد يعمل محلياً دون الحاجة لسيرفر. انقر مرتين هنا لفتحه في أي وقت.";
            _trayIcon.ShowBalloonTip(2600);

            Application.ApplicationExit += (s, e) =>
            {
                if (_trayIcon != null) _trayIcon.Visible = false;
                StopServer();
            };

            Application.Run();
        }
    }
}
