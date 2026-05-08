using System.Text.Json;

namespace ZohoCallLogTray;

public sealed class AppConfig
{
    public string ServerUrl { get; set; } = "http://localhost:3000";
    public string AgentEmail { get; set; } = "";
    public string Extension { get; set; } = "";
    public bool StartWithWindows { get; set; }

    public static string AppDirectory =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "ZohoCallLogTray");

    public static string ConfigPath => Path.Combine(AppDirectory, "config.json");

    public static AppConfig Load()
    {
        Directory.CreateDirectory(AppDirectory);

        if (!File.Exists(ConfigPath))
        {
            return new AppConfig();
        }

        try
        {
            var json = File.ReadAllText(ConfigPath);
            return JsonSerializer.Deserialize<AppConfig>(json) ?? new AppConfig();
        }
        catch (Exception ex)
        {
            ClientLogger.Log("Failed to read config: " + ex.Message);
            return new AppConfig();
        }
    }

    public void Save()
    {
        Directory.CreateDirectory(AppDirectory);
        var json = JsonSerializer.Serialize(this, new JsonSerializerOptions { WriteIndented = true });
        File.WriteAllText(ConfigPath, json);
    }
}
