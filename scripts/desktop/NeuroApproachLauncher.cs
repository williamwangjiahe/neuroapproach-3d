using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("NeuroApproach 3D")]
[assembly: AssemblyProduct("NeuroApproach 3D")]
[assembly: AssemblyDescription("交互式神经外科手术入路与颅脑三维解剖教学实验室")]
[assembly: AssemblyVersion("1.0.0.0")]

internal static class NeuroApproachLauncher
{
    private const string AppTitle = "NeuroApproach 3D";
    private const string MutexName = @"Local\NeuroApproach3D_SingleInstance";
    private const int AttachParentProcess = -1;
    private const int StdOutputHandle = -11;
    private const int StdErrorHandle = -12;
    private const int SwRestore = 9;

    private delegate bool EnumWindowsCallback(IntPtr window, IntPtr parameter);

    [DllImport("kernel32.dll")]
    private static extern bool AttachConsole(int processId);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GetStdHandle(int handle);

    [DllImport("kernel32.dll")]
    private static extern bool SetStdHandle(int handle, IntPtr value);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsCallback callback, IntPtr parameter);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr window);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder title, int maxCount);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out int processId);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr window, int command);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length > 0)
        {
            AttachDiagnosticConsole();
            try
            {
                switch (args[0])
                {
                    case "--self-test": return SelfTest(ReadOption(args, "--self-test-log"));
                    case "--serve-only": return ServeOnly(ReadOption(args, "--port-file"));
                    default: throw new ArgumentException("Unknown option: " + args[0]);
                }
            }
            catch (Exception error)
            {
                Console.Error.WriteLine("FAIL " + error.Message);
                return 1;
            }
        }

        try
        {
            return RunDesktop();
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, AppTitle, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    private static void AttachDiagnosticConsole()
    {
        IntPtr output = GetStdHandle(StdOutputHandle);
        IntPtr error = GetStdHandle(StdErrorHandle);
        if (AttachConsole(AttachParentProcess))
        {
            // A GUI executable can inherit redirection even before it attaches to a console.
            if (output != IntPtr.Zero && output != new IntPtr(-1)) SetStdHandle(StdOutputHandle, output);
            if (error != IntPtr.Zero && error != new IntPtr(-1)) SetStdHandle(StdErrorHandle, error);
        }
    }

    private static string ReadOption(string[] args, string option)
    {
        if (args.Length == 1) return null;
        if (args.Length == 3 && args[1] == option && !string.IsNullOrWhiteSpace(args[2])) return args[2];
        throw new ArgumentException("Expected " + args[0] + " [" + option + " <path>]");
    }

    private static int SelfTest(string logPath)
    {
        var lines = new List<string>();
        bool passed = false;
        try
        {
            using (var server = new AssetServer())
            {
                lines.Add("READY " + server.Url);
                passed = CheckAsset(server.Url, "", "text/html; charset=utf-8", "<!doctype html>", lines);
                passed &= CheckAsset(server.Url, "manifest.webmanifest", "application/manifest+json", "{", lines);
                passed &= CheckAsset(server.Url, "sw.js", "text/javascript; charset=utf-8", AssetServer.NoOpWorker, lines);
                passed &= CheckAsset(server.Url, "assets/atlas/skull_vault.glb", "model/gltf-binary", "glTF", lines);
            }
        }
        catch (Exception error)
        {
            lines.Add("FAIL " + error.Message);
            passed = false;
        }

        lines.Add(passed ? "PASS self-test" : "FAIL self-test");
        foreach (string line in lines) Console.WriteLine(line);
        if (logPath != null) File.WriteAllLines(logPath, lines, new UTF8Encoding(false));
        return passed ? 0 : 1;
    }

    private static bool CheckAsset(string url, string path, string contentType, string prefix, List<string> lines)
    {
        try
        {
            var request = (HttpWebRequest)WebRequest.Create(url + path);
            request.Proxy = null;
            request.KeepAlive = false;
            request.AllowAutoRedirect = false;
            request.Timeout = 5000;
            request.ReadWriteTimeout = 5000;
            using (var response = (HttpWebResponse)request.GetResponse())
            using (var body = new BinaryReader(response.GetResponseStream()))
            {
                if (response.StatusCode != HttpStatusCode.OK || response.ContentType != contentType)
                {
                    throw new IOException("Unexpected HTTP status or content type: " + response.StatusCode + " " + response.ContentType);
                }
                if (path == "sw.js" && response.ContentLength != Encoding.UTF8.GetByteCount(prefix))
                {
                    throw new IOException("Unexpected service worker length.");
                }
                if (Encoding.UTF8.GetString(body.ReadBytes(Encoding.UTF8.GetByteCount(prefix))) != prefix)
                {
                    throw new IOException(path.EndsWith(".glb", StringComparison.Ordinal) ? "Missing glTF magic bytes." : "Unexpected response body.");
                }

                string magic = path.EndsWith(".glb", StringComparison.Ordinal) ? ", glTF magic verified" : "";
                lines.Add(string.Format(CultureInfo.InvariantCulture, "PASS /{0} (HTTP 200, {1}, {2} bytes{3})",
                    path, contentType, response.ContentLength, magic));
                return true;
            }
        }
        catch (Exception error)
        {
            lines.Add("FAIL /" + path + " (" + error.Message + ")");
            return false;
        }
    }

    private static int ServeOnly(string portFile)
    {
        using (var server = new AssetServer())
        using (var stopped = new ManualResetEventSlim())
        {
            ConsoleCancelEventHandler onCancel = delegate(object sender, ConsoleCancelEventArgs args)
            {
                args.Cancel = true;
                stopped.Set();
            };
            EventHandler onExit = delegate { stopped.Set(); };
            Console.CancelKeyPress += onCancel;
            AppDomain.CurrentDomain.ProcessExit += onExit;
            try
            {
                if (portFile != null) File.WriteAllText(portFile, server.Url, new UTF8Encoding(false));
                Console.WriteLine("READY " + server.Url);
                stopped.Wait();
            }
            finally
            {
                AppDomain.CurrentDomain.ProcessExit -= onExit;
                Console.CancelKeyPress -= onCancel;
            }
        }
        return 0;
    }

    private static int RunDesktop()
    {
        using (var mutex = new Mutex(false, MutexName))
        {
            bool acquired;
            try { acquired = mutex.WaitOne(0); }
            catch (AbandonedMutexException) { acquired = true; }

            if (!acquired)
            {
                IntPtr existing = WaitForAppWindow(null, 2500);
                if (existing != IntPtr.Zero)
                {
                    ShowWindow(existing, SwRestore);
                    SetForegroundWindow(existing);
                }
                return 0;
            }

            try
            {
                using (var server = new AssetServer())
                {
                    string browser = FindBrowser();
                    if (browser == null || !RunBrowser(browser, server.Url)) RunTray(server.Url);
                }
                return 0;
            }
            finally
            {
                mutex.ReleaseMutex();
            }
        }
    }

    private static string FindBrowser()
    {
        string programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        string programFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
        string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string browser = FindExecutable(@"Microsoft\Edge\Application\msedge.exe", programFilesX86, programFiles, localAppData);
        return browser ?? FindExecutable(@"Google\Chrome\Application\chrome.exe", programFiles, programFilesX86, localAppData);
    }

    private static string FindExecutable(string relativePath, params string[] folders)
    {
        foreach (string folder in folders)
        {
            if (string.IsNullOrEmpty(folder)) continue;
            string candidate = Path.Combine(folder, relativePath);
            if (File.Exists(candidate)) return candidate;
        }
        return null;
    }

    private static bool RunBrowser(string browser, string url)
    {
        string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "NeuroApproach3D", "WebProfile");
        var startInfo = new ProcessStartInfo(browser,
            "--app=" + url + " --user-data-dir=\"" + profile + "\" --window-size=1440,900" +
            " --no-first-run --no-default-browser-check --disable-features=msEdgeSidebarV2") { UseShellExecute = false };

        try
        {
            using (Process process = Process.Start(startInfo))
            {
                if (process == null) return false;
                if (!process.WaitForExit(2000))
                {
                    process.WaitForExit();
                    return true;
                }
            }
        }
        catch (Win32Exception)
        {
            return false;
        }

        // Chromium can hand the app launch off to an existing process for this profile.
        if (WaitForAppWindow(browser, 8000) == IntPtr.Zero) return false;
        while (WaitForAppWindow(browser, 1000) != IntPtr.Zero) Thread.Sleep(250);
        return true;
    }

    private static IntPtr WaitForAppWindow(string browser, int timeoutMs)
    {
        var elapsed = Stopwatch.StartNew();
        do
        {
            IntPtr window = FindAppWindow(browser);
            if (window != IntPtr.Zero) return window;
            Thread.Sleep(100);
        } while (elapsed.ElapsedMilliseconds < timeoutMs);
        return IntPtr.Zero;
    }

    private static IntPtr FindAppWindow(string browser)
    {
        IntPtr result = IntPtr.Zero;
        var title = new StringBuilder(512);
        EnumWindows(delegate(IntPtr window, IntPtr parameter)
        {
            if (!IsWindowVisible(window)) return true;
            if (GetWindowText(window, title, title.Capacity) == 0 ||
                title.ToString().IndexOf(AppTitle, StringComparison.OrdinalIgnoreCase) < 0) return true;
            if (browser != null && !WindowBelongsToBrowser(window, browser)) return true;
            result = window;
            return false;
        }, IntPtr.Zero);
        return result;
    }

    private static bool WindowBelongsToBrowser(IntPtr window, string browser)
    {
        int processId;
        GetWindowThreadProcessId(window, out processId);
        try
        {
            using (Process process = Process.GetProcessById(processId))
            {
                return string.Equals(process.MainModule.FileName, browser, StringComparison.OrdinalIgnoreCase);
            }
        }
        catch (ArgumentException) { return false; }
        catch (InvalidOperationException) { return false; }
        catch (Win32Exception) { return false; }
    }

    private static void RunTray(string url)
    {
        Application.EnableVisualStyles();
        using (Icon icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath))
        using (var menu = new ContextMenuStrip())
        using (var tray = new NotifyIcon())
        {
            EventHandler open = delegate
            {
                try { using (Process.Start(url)) { } }
                catch (Win32Exception error)
                {
                    MessageBox.Show(error.Message, AppTitle, MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            };
            menu.Items.Add("打开 NeuroApproach 3D", null, open);
            menu.Items.Add("退出", null, delegate { Application.ExitThread(); });
            tray.Text = AppTitle;
            tray.Icon = icon ?? SystemIcons.Application;
            tray.ContextMenuStrip = menu;
            tray.DoubleClick += open;
            tray.Visible = true;
            open(tray, EventArgs.Empty);
            Application.Run();
        }
    }
}

internal sealed class AssetServer : IDisposable
{
    internal const string NoOpWorker = "self.addEventListener('install', function() { self.skipWaiting(); }); " +
        "self.addEventListener('activate', function(e) { e.waitUntil(self.clients.claim()); });";
    private static readonly byte[] WorkerBytes = Encoding.UTF8.GetBytes(NoOpWorker);
    private const int RequestTimeoutMs = 5000;
    private const int MaxHeaderBytes = 16 * 1024;
    private const int MaxRequestsPerConnection = 64;

    private sealed class RequestHeaders
    {
        internal string Line;
        internal bool KeepAlive;
        internal bool Close;
        internal bool HasBody;
    }

    private readonly Dictionary<string, byte[]> assets;
    private readonly TcpListener listener;
    private readonly Thread acceptThread;
    private readonly HashSet<TcpClient> clients = new HashSet<TcpClient>();
    private volatile bool stopping;

    internal AssetServer()
    {
        assets = LoadAssets();
        listener = StartListener();
        acceptThread = new Thread(AcceptClients) { IsBackground = true };
        acceptThread.Start();
    }

    internal string Url
    {
        get
        {
            return string.Format(CultureInfo.InvariantCulture, "http://127.0.0.1:{0}/", ((IPEndPoint)listener.LocalEndpoint).Port);
        }
    }

    private static Dictionary<string, byte[]> LoadAssets()
    {
        var files = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
        using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("dist.zip"))
        {
            if (stream == null) throw new InvalidDataException("Embedded resource dist.zip is missing.");
            using (var archive = new ZipArchive(stream, ZipArchiveMode.Read))
            {
                foreach (ZipArchiveEntry entry in archive.Entries)
                {
                    string path = entry.FullName.Replace('\\', '/').TrimStart('/');
                    if (path.Length == 0 || path.EndsWith("/", StringComparison.Ordinal)) continue;
                    using (Stream input = entry.Open())
                    using (var data = new MemoryStream())
                    {
                        input.CopyTo(data);
                        files.Add(path, data.ToArray());
                    }
                }
            }
        }
        return files;
    }

    private static TcpListener StartListener()
    {
        for (int port = 4173; port <= 4190; port++)
        {
            try { return BindListener(port); }
            catch (SocketException error)
            {
                if (error.SocketErrorCode != SocketError.AddressAlreadyInUse &&
                    error.SocketErrorCode != SocketError.AccessDenied) throw;
            }
        }
        return BindListener(0);
    }

    private static TcpListener BindListener(int port)
    {
        var server = new TcpListener(IPAddress.Loopback, port);
        try
        {
            server.ExclusiveAddressUse = true;
            server.Start();
            return server;
        }
        catch
        {
            server.Stop();
            throw;
        }
    }

    private void AcceptClients()
    {
        while (!stopping)
        {
            try
            {
                TcpClient client = listener.AcceptTcpClient();
                lock (clients) clients.Add(client);
                ThreadPool.QueueUserWorkItem(HandleRequest, client);
            }
            catch (SocketException) { if (stopping) return; }
            catch (ObjectDisposedException) { return; }
        }
    }

    private void HandleRequest(object state)
    {
        using (var client = (TcpClient)state)
        {
            try
            {
                using (NetworkStream stream = client.GetStream())
                {
                    stream.WriteTimeout = RequestTimeoutMs;
                    var buffer = new byte[MaxHeaderBytes];
                    int buffered = 0;
                    for (int index = 0; index < MaxRequestsPerConnection && !stopping; index++)
                    {
                        RequestHeaders request = ReadRequestHeaders(stream, buffer, ref buffered);
                        if (request == null) break;
                        string[] parts = (request.Line ?? "").Split(' ');
                        bool head = parts[0] == "HEAD";
                        if (parts.Length != 3 || (parts[2] != "HTTP/1.0" && parts[2] != "HTTP/1.1"))
                        {
                            SendError(stream, "400 Bad Request", head, false);
                            break;
                        }
                        if (!head && parts[0] != "GET")
                        {
                            SendError(stream, "405 Method Not Allowed", false, false);
                            break;
                        }

                        string path = GetAssetPath(parts[1]);
                        if (path == null || request.HasBody)
                        {
                            SendError(stream, "400 Bad Request", head, false);
                            break;
                        }

                        bool keepAlive = !request.Close && (parts[2] == "HTTP/1.1" || request.KeepAlive) &&
                            index < MaxRequestsPerConnection - 1;
                        byte[] data;
                        if (string.Equals(path, "sw.js", StringComparison.OrdinalIgnoreCase))
                            SendResponse(stream, "200 OK", "text/javascript; charset=utf-8", WorkerBytes, head, keepAlive, "no-cache");
                        else if (assets.TryGetValue(path, out data))
                        {
                            string cache = path.StartsWith("assets/", StringComparison.OrdinalIgnoreCase) ? "public, max-age=3600" : "no-cache";
                            SendResponse(stream, "200 OK", ContentType(path), data, head, keepAlive, cache);
                        }
                        else SendError(stream, "404 Not Found", head, keepAlive);

                        if (!keepAlive) break;
                    }
                }
            }
            catch (IOException) { }
            catch (SocketException) { }
            catch (ObjectDisposedException) { }
            finally { lock (clients) clients.Remove(client); }
        }
    }

    private static RequestHeaders ReadRequestHeaders(NetworkStream stream, byte[] buffer, ref int buffered)
    {
        var timer = Stopwatch.StartNew();
        int searchFrom = 3;
        while (true)
        {
            for (int index = searchFrom; index < buffered; index++)
            {
                if (buffer[index - 3] != '\r' || buffer[index - 2] != '\n' || buffer[index - 1] != '\r' || buffer[index] != '\n') continue;
                RequestHeaders request = ParseRequestHeaders(buffer, index - 3);
                buffered -= index + 1;
                Buffer.BlockCopy(buffer, index + 1, buffer, 0, buffered);
                return request;
            }
            if (buffered == buffer.Length) return new RequestHeaders();

            int remaining = RequestTimeoutMs - (int)timer.ElapsedMilliseconds;
            if (remaining <= 0) return null;
            stream.ReadTimeout = remaining;
            searchFrom = Math.Max(3, buffered);
            int count;
            try { count = stream.Read(buffer, buffered, buffer.Length - buffered); }
            catch (IOException error)
            {
                var socketError = error.InnerException as SocketException;
                if (socketError != null && (socketError.SocketErrorCode == SocketError.TimedOut ||
                    socketError.SocketErrorCode == SocketError.WouldBlock)) return null;
                throw;
            }
            if (count == 0) return null;
            buffered += count;
        }
    }

    private static RequestHeaders ParseRequestHeaders(byte[] buffer, int length)
    {
        string[] lines = Encoding.ASCII.GetString(buffer, 0, length).Split(new[] { "\r\n" }, StringSplitOptions.None);
        for (int index = 0; index < lines[0].Length; index++)
        {
            if (buffer[index] < 32 || buffer[index] > 126) return new RequestHeaders();
        }
        var request = new RequestHeaders { Line = lines[0] };
        for (int index = 1; index < lines.Length; index++)
        {
            string line = lines[index];
            int colon = line.IndexOf(':');
            if (colon <= 0 || char.IsWhiteSpace(line[0]) || char.IsWhiteSpace(line[colon - 1])) return new RequestHeaders();
            string name = line.Substring(0, colon);
            string value = line.Substring(colon + 1).Trim();
            if (string.Equals(name, "Connection", StringComparison.OrdinalIgnoreCase))
            {
                foreach (string part in value.Split(','))
                {
                    string token = part.Trim();
                    if (string.Equals(token, "close", StringComparison.OrdinalIgnoreCase)) request.Close = true;
                    if (string.Equals(token, "keep-alive", StringComparison.OrdinalIgnoreCase)) request.KeepAlive = true;
                }
            }
            else if (string.Equals(name, "Content-Length", StringComparison.OrdinalIgnoreCase))
            {
                ulong size;
                if (!ulong.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out size) || size != 0)
                    request.HasBody = true;
            }
            else if (string.Equals(name, "Transfer-Encoding", StringComparison.OrdinalIgnoreCase)) request.HasBody = true;
        }
        return request;
    }

    private static string GetAssetPath(string target)
    {
        if (!target.StartsWith("/", StringComparison.Ordinal)) return null;
        int query = target.IndexOf('?');
        if (query >= 0) target = target.Substring(0, query);
        string path = Uri.UnescapeDataString(target);
        if (path.StartsWith("//", StringComparison.Ordinal) || path.Contains("..") || path.IndexOf('\\') >= 0 ||
            path.IndexOf('\0') >= 0) return null;
        return path == "/" ? "index.html" : path.Substring(1);
    }

    private static void SendError(NetworkStream stream, string status, bool head, bool keepAlive)
    {
        SendResponse(stream, status, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes(status + "\n"), head, keepAlive, "no-cache");
    }

    private static void SendResponse(NetworkStream stream, string status, string contentType, byte[] body, bool head, bool keepAlive, string cache)
    {
        string allow = status == "405 Method Not Allowed" ? "Allow: GET, HEAD\r\n" : "";
        string connection = keepAlive ? "keep-alive\r\nKeep-Alive: timeout=5, max=64" : "close";
        string header = string.Format(CultureInfo.InvariantCulture,
            "HTTP/1.1 {0}\r\nContent-Type: {1}\r\nContent-Length: {2}\r\nCache-Control: {3}\r\nConnection: {4}\r\n{5}\r\n",
            status, contentType, body.Length, cache, connection, allow);
        byte[] bytes = Encoding.ASCII.GetBytes(header);
        stream.Write(bytes, 0, bytes.Length);
        if (!head) stream.Write(body, 0, body.Length);
    }

    private static string ContentType(string path)
    {
        switch (Path.GetExtension(path).ToLowerInvariant())
        {
            case ".html": return "text/html; charset=utf-8";
            case ".js":
            case ".mjs": return "text/javascript; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".json": return "application/json; charset=utf-8";
            case ".webmanifest": return "application/manifest+json";
            case ".glb": return "model/gltf-binary";
            case ".wasm": return "application/wasm";
            case ".png": return "image/png";
            case ".svg": return "image/svg+xml";
            case ".ico": return "image/x-icon";
            default: return "application/octet-stream";
        }
    }

    public void Dispose()
    {
        stopping = true;
        listener.Stop();
        acceptThread.Join();
        lock (clients)
        {
            foreach (TcpClient client in clients) client.Close();
        }
    }
}
