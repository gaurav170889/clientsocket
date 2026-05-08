namespace ZohoCallLogTray;

public static class ClientLogger
{
    private static readonly object Sync = new();

    public static string LogPath => Path.Combine(AppConfig.AppDirectory, "client.log");

    public static void Log(string message)
    {
        try
        {
            Directory.CreateDirectory(AppConfig.AppDirectory);
            lock (Sync)
            {
                File.AppendAllText(LogPath, $"{DateTimeOffset.Now:u} {message}{Environment.NewLine}");
            }
        }
        catch
        {
            // Logging must never crash the tray app.
        }
    }
}
