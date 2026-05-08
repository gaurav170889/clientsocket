namespace ZohoCallLogTray;

public sealed class ConfigForm : Form
{
    private readonly TextBox _serverUrl = new();
    private readonly TextBox _agentEmail = new();
    private readonly TextBox _extension = new();
    private readonly CheckBox _startWithWindows = new();
    private readonly Button _saveButton = new();
    private readonly Button _cancelButton = new();

    public AppConfig Config { get; }

    public ConfigForm(AppConfig config)
    {
        Config = config;
        Text = "Zoho Call Log Tray Settings";
        Width = 460;
        Height = 310;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;

        var layout = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            Padding = new Padding(14),
            RowCount = 5,
            ColumnCount = 2
        };
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 125));
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));

        AddRow(layout, 0, "Server URL", _serverUrl);
        AddRow(layout, 1, "Agent email", _agentEmail);
        AddRow(layout, 2, "Extension", _extension);

        _startWithWindows.Text = "Start with Windows";
        _startWithWindows.AutoSize = true;
        layout.Controls.Add(_startWithWindows, 1, 3);

        var buttons = new FlowLayoutPanel
        {
            FlowDirection = FlowDirection.RightToLeft,
            Dock = DockStyle.Fill
        };
        _saveButton.Text = "Save";
        _saveButton.Width = 90;
        _cancelButton.Text = "Cancel";
        _cancelButton.Width = 90;
        buttons.Controls.Add(_saveButton);
        buttons.Controls.Add(_cancelButton);
        layout.Controls.Add(buttons, 1, 4);

        Controls.Add(layout);

        _serverUrl.Text = config.ServerUrl;
        _agentEmail.Text = config.AgentEmail;
        _extension.Text = config.Extension;
        _startWithWindows.Checked = config.StartWithWindows || StartupManager.IsEnabled();

        _saveButton.Click += (_, _) => SaveAndClose();
        _cancelButton.Click += (_, _) => DialogResult = DialogResult.Cancel;
    }

    private static void AddRow(TableLayoutPanel layout, int row, string labelText, TextBox textBox)
    {
        var label = new Label
        {
            Text = labelText,
            TextAlign = ContentAlignment.MiddleLeft,
            Dock = DockStyle.Fill
        };
        textBox.Dock = DockStyle.Fill;
        layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 38));
        layout.Controls.Add(label, 0, row);
        layout.Controls.Add(textBox, 1, row);
    }

    private void SaveAndClose()
    {
        if (!Uri.TryCreate(_serverUrl.Text.Trim(), UriKind.Absolute, out _))
        {
            MessageBox.Show("Enter a valid server URL.", "Invalid settings", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        if (string.IsNullOrWhiteSpace(_agentEmail.Text) || string.IsNullOrWhiteSpace(_extension.Text))
        {
            MessageBox.Show("Enter agent email and extension.", "Invalid settings", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        Config.ServerUrl = _serverUrl.Text.Trim().TrimEnd('/');
        Config.AgentEmail = _agentEmail.Text.Trim().ToLowerInvariant();
        Config.Extension = _extension.Text.Trim();
        Config.StartWithWindows = _startWithWindows.Checked;
        Config.Save();
        StartupManager.SetEnabled(Config.StartWithWindows);
        DialogResult = DialogResult.OK;
    }
}
