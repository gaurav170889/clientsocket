using System.Diagnostics;
using System.Text.Json.Serialization;
using SocketIOClient;
using SocketIOClient.Transport;

namespace ZohoCallLogTray;

public sealed class TrayAppContext : ApplicationContext
{
    private readonly NotifyIcon _notifyIcon;
    private readonly ToolStripMenuItem _statusItem;
    private readonly ToolStripMenuItem _connectItem;
    private AppConfig _config;
    private SocketIOClient.SocketIO? _socket;
    private bool _closing;

    public TrayAppContext()
    {
        _config = AppConfig.Load();

        _statusItem = new ToolStripMenuItem("Disconnected") { Enabled = false };
        _connectItem = new ToolStripMenuItem("Reconnect", null, async (_, _) => await ReconnectAsync());

        var menu = new ContextMenuStrip();
        menu.Items.Add(_statusItem);
        menu.Items.Add(_connectItem);
        menu.Items.Add(new ToolStripMenuItem("Settings", null, async (_, _) => await ShowSettingsAsync()));
        menu.Items.Add(new ToolStripMenuItem("Open Log", null, (_, _) => OpenLogFile()));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(new ToolStripMenuItem("Exit", null, async (_, _) => await ExitAsync()));

        _notifyIcon = new NotifyIcon
        {
            Icon = SystemIcons.Application,
            Text = "Zoho Call Log Tray",
            ContextMenuStrip = menu,
            Visible = true
        };
        _notifyIcon.DoubleClick += async (_, _) => await ShowSettingsAsync();

        if (NeedsConfiguration())
        {
            _ = ShowSettingsAsync();
        }
        else
        {
            _ = ConnectAsync();
        }
    }

    private bool NeedsConfiguration() =>
        string.IsNullOrWhiteSpace(_config.ServerUrl)
        || string.IsNullOrWhiteSpace(_config.AgentEmail)
        || string.IsNullOrWhiteSpace(_config.Extension);

    private async Task ShowSettingsAsync()
    {
        using var form = new ConfigForm(_config);
        if (form.ShowDialog() == DialogResult.OK)
        {
            _config = form.Config;
            await ReconnectAsync();
        }
    }

    private async Task ConnectAsync()
    {
        if (NeedsConfiguration())
        {
            SetStatus("Settings required", false);
            return;
        }

        try
        {
            await DisconnectSocketAsync();

            _socket = new SocketIOClient.SocketIO(_config.ServerUrl, new SocketIOOptions
            {
                Reconnection = true,
                ReconnectionAttempts = int.MaxValue,
                ReconnectionDelay = 2000,
                Transport = TransportProtocol.WebSocket
            });

            _socket.OnConnected += async (_, _) =>
            {
                ClientLogger.Log("Connected to server.");
                SetStatus("Connected", true);
                await RegisterAgentAsync();
            };

            _socket.OnDisconnected += (_, reason) =>
            {
                ClientLogger.Log("Disconnected: " + reason);
                if (!_closing)
                {
                    SetStatus("Disconnected", false);
                }
            };

            _socket.OnError += (_, error) =>
            {
                ClientLogger.Log("Socket error: " + error);
                SetStatus("Connection error", false);
            };

            _socket.On("registered", response =>
            {
                ClientLogger.Log("Agent registered with server.");
                SetStatus("Connected", true);
            });

            _socket.On("registration_failed", response =>
            {
                var message = response.GetValue<ServerMessage>()?.Message ?? "Registration failed";
                ClientLogger.Log(message);
                SetStatus("Auth failed", false);
            });

            _socket.On("open_call_log_url", async response =>
            {
                var payload = response.GetValue<CallLogPayload>();
                if (payload == null || string.IsNullOrWhiteSpace(payload.SocketEventId) || string.IsNullOrWhiteSpace(payload.CallLogUrl))
                {
                    ClientLogger.Log("Received invalid call-log payload.");
                    return;
                }

                await OpenCallLogAsync(payload);
            });

            SetStatus("Connecting", false);
            await _socket.ConnectAsync();
        }
        catch (Exception ex)
        {
            ClientLogger.Log("Connect failed: " + ex.Message);
            SetStatus("Connection failed", false);
        }
    }

    private async Task RegisterAgentAsync()
    {
        if (_socket == null) return;

        await _socket.EmitAsync("register_agent", new
        {
            email = _config.AgentEmail,
            extension = _config.Extension
        });
    }

    private async Task OpenCallLogAsync(CallLogPayload payload)
    {
        var status = "opened";

        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = payload.CallLogUrl,
                UseShellExecute = true
            });
            ClientLogger.Log($"Opened call log {payload.ZohoCallId}: {payload.CallLogUrl}");
        }
        catch (Exception ex)
        {
            status = "failed";
            ClientLogger.Log("Failed to open URL: " + ex.Message);
        }

        try
        {
            if (_socket != null)
            {
                await _socket.EmitAsync("call_log_opened_ack", new
                {
                    socket_event_id = payload.SocketEventId,
                    status
                });
            }
        }
        catch (Exception ex)
        {
            ClientLogger.Log("Failed to send acknowledgement: " + ex.Message);
        }
    }

    private async Task ReconnectAsync()
    {
        await ConnectAsync();
    }

    private async Task DisconnectSocketAsync()
    {
        if (_socket == null) return;

        try
        {
            await _socket.DisconnectAsync();
            _socket.Dispose();
        }
        catch (Exception ex)
        {
            ClientLogger.Log("Disconnect failed: " + ex.Message);
        }
        finally
        {
            _socket = null;
        }
    }

    private void OpenLogFile()
    {
        try
        {
            Directory.CreateDirectory(AppConfig.AppDirectory);
            if (!File.Exists(ClientLogger.LogPath))
            {
                File.WriteAllText(ClientLogger.LogPath, "");
            }

            Process.Start(new ProcessStartInfo
            {
                FileName = ClientLogger.LogPath,
                UseShellExecute = true
            });
        }
        catch (Exception ex)
        {
            ClientLogger.Log("Failed to open log file: " + ex.Message);
        }
    }

    private void SetStatus(string text, bool connected)
    {
        if (_notifyIcon.ContextMenuStrip?.InvokeRequired == true)
        {
            _notifyIcon.ContextMenuStrip.BeginInvoke(new Action(() => SetStatus(text, connected)));
            return;
        }

        _statusItem.Text = text;
        _notifyIcon.Text = $"Zoho Call Log Tray - {text}";
        _notifyIcon.Icon = connected ? SystemIcons.Shield : SystemIcons.Application;
        _connectItem.Enabled = !connected;
    }

    private async Task ExitAsync()
    {
        _closing = true;
        _notifyIcon.Visible = false;
        await DisconnectSocketAsync();
        _notifyIcon.Dispose();
        ExitThread();
    }

    public sealed class ServerMessage
    {
        [JsonPropertyName("message")]
        public string? Message { get; set; }
    }

    public sealed class CallLogPayload
    {
        [JsonPropertyName("socket_event_id")]
        public string? SocketEventId { get; set; }

        [JsonPropertyName("zoho_call_id")]
        public string? ZohoCallId { get; set; }

        [JsonPropertyName("call_log_url")]
        public string? CallLogUrl { get; set; }
    }
}
