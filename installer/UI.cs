// Lainecord installer
// Copyright (c) 2026 Lainecord contributors
// SPDX-License-Identifier: GPL-3.0-or-later

using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;

namespace Lainecord
{
    public class UI
    {
        const string Xaml = @"
<Window xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml'
        Title='Lainecord Setup' Width='620' Height='740' WindowStyle='None' AllowsTransparency='True' Background='Transparent'
        ResizeMode='CanMinimize' WindowStartupLocation='CenterScreen' FontFamily='Segoe UI Variable Text, Segoe UI' Foreground='White'
        TextOptions.TextFormattingMode='Ideal' UseLayoutRounding='True'>
  <Window.Resources>
    <LinearGradientBrush x:Key='Edge' StartPoint='0,0' EndPoint='0,1'>
      <GradientStop Color='#66FFFFFF' Offset='0'/><GradientStop Color='#14FFFFFF' Offset='0.35'/><GradientStop Color='#1FFFFFFF' Offset='1'/>
    </LinearGradientBrush>
    <LinearGradientBrush x:Key='Glass' StartPoint='0,0' EndPoint='0.6,1'>
      <GradientStop Color='#2BFFFFFF' Offset='0'/><GradientStop Color='#12FFFFFF' Offset='0.5'/><GradientStop Color='#0DFFFFFF' Offset='1'/>
    </LinearGradientBrush>
    <LinearGradientBrush x:Key='Accent' StartPoint='0,0' EndPoint='1,1'>
      <GradientStop Color='#7C5CFF' Offset='0'/><GradientStop Color='#B14DD8' Offset='1'/>
    </LinearGradientBrush>
    <Style x:Key='Focus'>
      <Setter Property='Control.Template'><Setter.Value><ControlTemplate><Border Margin='-3' CornerRadius='26' BorderBrush='White' BorderThickness='2'/></ControlTemplate></Setter.Value></Setter>
    </Style>
    <Style x:Key='Pill' TargetType='Button'>
      <Setter Property='Foreground' Value='White'/><Setter Property='FontSize' Value='14'/><Setter Property='FontWeight' Value='SemiBold'/>
      <Setter Property='Height' Value='46'/><Setter Property='Padding' Value='24,0'/><Setter Property='Cursor' Value='Hand'/>
      <Setter Property='FocusVisualStyle' Value='{StaticResource Focus}'/>
      <Setter Property='Background' Value='#24FFFFFF'/>
      <Setter Property='Template'><Setter.Value><ControlTemplate TargetType='Button'>
        <Grid x:Name='G' RenderTransformOrigin='0.5,0.5'>
          <Border Background='{TemplateBinding Background}' CornerRadius='23' BorderBrush='{StaticResource Edge}' BorderThickness='1'/>
          <Border x:Name='H' CornerRadius='23' Background='White' Opacity='0'/>
          <ContentPresenter Margin='{TemplateBinding Padding}' HorizontalAlignment='Center' VerticalAlignment='Center'/>
        </Grid>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='H' Property='Opacity' Value='0.1'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='G' Property='RenderTransform'><Setter.Value><ScaleTransform ScaleX='0.97' ScaleY='0.97'/></Setter.Value></Setter></Trigger>
          <Trigger Property='IsEnabled' Value='False'><Setter TargetName='G' Property='Opacity' Value='0.4'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate></Setter.Value></Setter>
    </Style>
    <Style x:Key='Light' TargetType='Button'>
      <Setter Property='Width' Value='14'/><Setter Property='Height' Value='14'/><Setter Property='Margin' Value='10,0,0,0'/><Setter Property='Cursor' Value='Hand'/>
      <Setter Property='Template'><Setter.Value><ControlTemplate TargetType='Button'><Ellipse x:Name='E' Fill='{TemplateBinding Background}'/>
        <ControlTemplate.Triggers><Trigger Property='IsMouseOver' Value='True'><Setter TargetName='E' Property='Opacity' Value='0.75'/></Trigger></ControlTemplate.Triggers>
      </ControlTemplate></Setter.Value></Setter>
    </Style>
    <Style x:Key='Card' TargetType='ToggleButton'>
      <Setter Property='Foreground' Value='White'/><Setter Property='Height' Value='68'/><Setter Property='Margin' Value='0,0,0,10'/><Setter Property='Cursor' Value='Hand'/>
      <Setter Property='FocusVisualStyle' Value='{StaticResource Focus}'/>
      <Setter Property='HorizontalContentAlignment' Value='Stretch'/>
      <Setter Property='Template'><Setter.Value><ControlTemplate TargetType='ToggleButton'>
        <Grid>
          <Border x:Name='B' Background='{StaticResource Glass}' CornerRadius='22' BorderBrush='{StaticResource Edge}' BorderThickness='1'/>
          <Border x:Name='S' CornerRadius='22' BorderBrush='#A78BFF' BorderThickness='2' Background='#337C5CFF' Opacity='0'/>
          <ContentPresenter Margin='18,0' VerticalAlignment='Center'/>
        </Grid>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='B' Property='Background' Value='#26FFFFFF'/></Trigger>
          <Trigger Property='IsChecked' Value='True'><Setter TargetName='S' Property='Opacity' Value='1'/></Trigger>
          <Trigger Property='IsEnabled' Value='False'><Setter Property='Opacity' Value='0.4'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate></Setter.Value></Setter>
    </Style>
    <Style x:Key='Link' TargetType='Button'>
      <Setter Property='Foreground' Value='#CCFFFFFF'/><Setter Property='FontSize' Value='12'/><Setter Property='Cursor' Value='Hand'/>
      <Setter Property='Template'><Setter.Value><ControlTemplate TargetType='Button'><Border Background='Transparent' Padding='4,2'><TextBlock x:Name='T' Text='{TemplateBinding Content}'/></Border>
        <ControlTemplate.Triggers><Trigger Property='IsMouseOver' Value='True'><Setter TargetName='T' Property='TextDecorations' Value='Underline'/></Trigger></ControlTemplate.Triggers>
      </ControlTemplate></Setter.Value></Setter>
    </Style>
  </Window.Resources>
  <Grid x:Name='Root' Margin='30'>
    <Border CornerRadius='32' Background='#16122E'><Border.Effect><DropShadowEffect BlurRadius='34' ShadowDepth='8' Opacity='0.55'/></Border.Effect></Border>
    <Grid x:Name='Clip'>
      <Rectangle Fill='#16122E'/>
      <Ellipse Width='620' Height='520' HorizontalAlignment='Left' VerticalAlignment='Top' Margin='-260,-240,0,0'><Ellipse.Fill><RadialGradientBrush><GradientStop Color='#CC7C5CFF' Offset='0'/><GradientStop Color='#007C5CFF' Offset='1'/></RadialGradientBrush></Ellipse.Fill></Ellipse>
      <Ellipse Width='520' Height='460' HorizontalAlignment='Right' VerticalAlignment='Top' Margin='0,-200,-220,0'><Ellipse.Fill><RadialGradientBrush><GradientStop Color='#993A8EFF' Offset='0'/><GradientStop Color='#003A8EFF' Offset='1'/></RadialGradientBrush></Ellipse.Fill></Ellipse>
      <Ellipse Width='620' Height='560' HorizontalAlignment='Right' VerticalAlignment='Bottom' Margin='0,0,-260,-280'><Ellipse.Fill><RadialGradientBrush><GradientStop Color='#88FF5E9E' Offset='0'/><GradientStop Color='#00FF5E9E' Offset='1'/></RadialGradientBrush></Ellipse.Fill></Ellipse>
    </Grid>
    <Border CornerRadius='32' BorderBrush='{StaticResource Edge}' BorderThickness='1.2'/>
    <Grid x:Name='Drag' Background='Transparent' Height='56' VerticalAlignment='Top'>
      <StackPanel Orientation='Horizontal' HorizontalAlignment='Right' VerticalAlignment='Center' Margin='0,0,24,0'>
        <Button x:Name='Min' Style='{StaticResource Light}' Background='#FEBC2E' ToolTip='Minimize' AutomationProperties.Name='Minimize'/>
        <Button x:Name='Close' Style='{StaticResource Light}' Background='#FF5F57' ToolTip='Close' AutomationProperties.Name='Close'/>
      </StackPanel>
    </Grid>
    <Grid x:Name='MainPage' Margin='40,52,40,24'>
      <Grid.RowDefinitions><RowDefinition Height='Auto'/><RowDefinition Height='*'/><RowDefinition Height='Auto'/><RowDefinition Height='Auto'/></Grid.RowDefinitions>
      <StackPanel HorizontalAlignment='Center'>
        <Image x:Name='Logo' Width='72' Height='72'><Image.Effect><DropShadowEffect BlurRadius='24' ShadowDepth='6' Opacity='0.4' Color='#7C5CFF'/></Image.Effect></Image>
        <TextBlock Text='Lainecord' FontSize='30' FontWeight='Bold' HorizontalAlignment='Center' Margin='0,12,0,2'/>
        <TextBlock x:Name='Subtitle' FontSize='14' Foreground='#CCFFFFFF' HorizontalAlignment='Center'/>
      </StackPanel>
      <StackPanel x:Name='List' Grid.Row='1' VerticalAlignment='Center' Margin='0,12,0,6'/>
      <Border Grid.Row='2' CornerRadius='18' Background='#1AFFFFFF' Padding='16,11' Margin='0,0,0,16'>
        <TextBlock TextWrapping='Wrap' FontSize='12' LineHeight='17' Foreground='#D9FFFFFF' Text='Client mods are against Discord&#39;s Terms of Service. Account bans for them are uncommon, but possible. Lainecord is not made by or connected to Discord.'/>
      </Border>
      <StackPanel Grid.Row='3'>
        <Grid>
          <Grid.ColumnDefinitions><ColumnDefinition Width='Auto'/><ColumnDefinition Width='*'/></Grid.ColumnDefinitions>
          <Button x:Name='Remove' Style='{StaticResource Pill}' Content='Uninstall' Margin='0,0,12,0'/>
          <Button x:Name='Go' Grid.Column='1' Style='{StaticResource Pill}' Background='{StaticResource Accent}' Content='Install' IsDefault='True'/>
        </Grid>
        <StackPanel Orientation='Horizontal' HorizontalAlignment='Center' Margin='0,12,0,0'>
          <TextBlock x:Name='Ver' FontSize='12' Foreground='#99FFFFFF' VerticalAlignment='Center' Margin='0,0,6,0'/>
          <Button x:Name='License' Style='{StaticResource Link}' Content='License (GPL-3.0)'/>
        </StackPanel>
      </StackPanel>
    </Grid>
    <Grid x:Name='Overlay' Visibility='Collapsed'>
      <Border CornerRadius='32' Background='#B3100C22'/>
      <Border x:Name='Dialog' Width='400' VerticalAlignment='Center' CornerRadius='30' Background='#FF1E1838' BorderBrush='{StaticResource Edge}' BorderThickness='1.2' Padding='30,28' RenderTransformOrigin='0.5,0.5'>
        <StackPanel>
          <Grid Width='64' Height='64' Margin='0,0,0,14'>
            <Ellipse x:Name='MarkBg' Fill='{StaticResource Accent}'/>
            <Path x:Name='Mark' Stroke='White' StrokeThickness='4.5' StrokeStartLineCap='Round' StrokeEndLineCap='Round' StrokeLineJoin='Round' HorizontalAlignment='Center' VerticalAlignment='Center'/>
          </Grid>
          <TextBlock x:Name='DTitle' FontSize='20' FontWeight='Bold' HorizontalAlignment='Center' TextAlignment='Center' TextWrapping='Wrap'/>
          <TextBlock x:Name='DText' FontSize='13.5' LineHeight='20' Foreground='#D9FFFFFF' TextAlignment='Center' TextWrapping='Wrap' Margin='0,8,0,20'/>
          <Grid x:Name='Busy' Height='6' Margin='0,0,0,6'><Border CornerRadius='3' Background='#26FFFFFF'/><Border x:Name='BusyBar' CornerRadius='3' Background='White' Width='90' HorizontalAlignment='Left'><Border.RenderTransform><TranslateTransform/></Border.RenderTransform></Border></Grid>
          <Button x:Name='Yes' Style='{StaticResource Pill}' Background='{StaticResource Accent}' Margin='0,0,0,10'/>
          <Button x:Name='No' Style='{StaticResource Pill}'/>
        </StackPanel>
      </Border>
    </Grid>
  </Grid>
</Window>";

        readonly Window window;
        readonly Dictionary<Branch, System.Windows.Controls.Primitives.ToggleButton> cards = new Dictionary<Branch, System.Windows.Controls.Primitives.ToggleButton>();
        Branch selected;
        Action onYes, onNo;
        bool busy;

        T Get<T>(string name) where T : class { return (T)window.FindName(name); }

        UI()
        {
            window = (Window)XamlReader.Parse(Xaml);
            var logo = LoadLogo();
            Get<Image>("Logo").Source = logo;
            window.Icon = logo;
            Get<TextBlock>("Ver").Text = "Version " + Core.Version + "  ·";
            Get<Grid>("Clip").Clip = new RectangleGeometry(new Rect(0, 0, window.Width - 60, window.Height - 60), 32, 32);

            Get<Grid>("Drag").MouseLeftButtonDown += (s, e) => window.DragMove();
            Get<Button>("Min").Click += (s, e) => window.WindowState = WindowState.Minimized;
            Get<Button>("Close").Click += (s, e) => window.Close();
            Get<Button>("Go").Click += (s, e) => Start(true);
            Get<Button>("Remove").Click += (s, e) => Start(false);
            Get<Button>("License").Click += (s, e) => ShowLicense();
            Get<Button>("Yes").Click += (s, e) => { if (onYes != null) onYes(); };
            Get<Button>("No").Click += (s, e) => { if (onNo != null) onNo(); };
            window.Closing += (s, e) => e.Cancel = busy; // don't stop halfway through
            window.KeyDown += (s, e) =>
            {
                if (e.Key != Key.Escape || busy) return;
                if (Get<Grid>("Overlay").Visibility == Visibility.Visible) { if (onNo != null) onNo(); }
                else window.Close();
            };

            Refresh();
        }

        static BitmapImage LoadLogo()
        {
            var image = new BitmapImage();
            image.BeginInit();
            image.CacheOption = BitmapCacheOption.OnLoad;
            image.StreamSource = System.Reflection.Assembly.GetExecutingAssembly().GetManifestResourceStream("logo.png");
            image.EndInit();
            return image;
        }

        static string Describe(State s)
        {
            switch (s)
            {
                case State.Installed: return "Lainecord is installed";
                case State.OtherMod: return "Another mod is installed. It can be restored later";
                case State.Unmodified: return "Ready to install";
                default: return "Not found on this PC";
            }
        }

        void Refresh()
        {
            var list = Get<StackPanel>("List");
            list.Children.Clear();
            cards.Clear();
            var states = Branch.All.ToDictionary(b => b, b => Core.GetState(b));
            if (selected == null || states[selected] == State.Missing)
                selected = Branch.All.FirstOrDefault(b => states[b] == State.Installed) ?? Branch.All.FirstOrDefault(b => states[b] != State.Missing);

            foreach (var b in Branch.All)
            {
                var branch = b;
                var state = states[b];
                var dot = new Ellipse
                {
                    Width = 10,
                    Height = 10,
                    VerticalAlignment = VerticalAlignment.Center,
                    HorizontalAlignment = HorizontalAlignment.Right,
                    Fill = new SolidColorBrush(state == State.Installed ? Color.FromRgb(0x5B, 0xE5, 0x84) : state == State.OtherMod ? Color.FromRgb(0xFE, 0xBC, 0x2E) : Color.FromArgb(0x55, 255, 255, 255))
                };
                var text = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
                text.Children.Add(new TextBlock { Text = b.Name, FontSize = 15, FontWeight = FontWeights.SemiBold });
                text.Children.Add(new TextBlock { Text = Describe(state), FontSize = 12.5, Margin = new Thickness(0, 2, 0, 0), Foreground = new SolidColorBrush(Color.FromArgb(0xCC, 255, 255, 255)) });
                var grid = new Grid { Width = 440 };
                grid.Children.Add(text);
                grid.Children.Add(dot);

                var card = new System.Windows.Controls.Primitives.ToggleButton { Style = (Style)window.FindResource("Card"), Content = grid, IsEnabled = state != State.Missing, IsChecked = b == selected };
                System.Windows.Automation.AutomationProperties.SetName(card, b.Name + ", " + Describe(state));
                card.Click += (s, e) => { selected = branch; UpdateSelection(); };
                cards[b] = card;
                list.Children.Add(card);
            }
            UpdateSelection();
        }

        void UpdateSelection()
        {
            foreach (var c in cards) c.Value.IsChecked = c.Key == selected;
            var state = selected == null ? State.Missing : Core.GetState(selected);
            var go = Get<Button>("Go");
            go.IsEnabled = state != State.Missing;
            go.Content = state == State.Installed ? "Update" : "Install";
            var remove = Get<Button>("Remove");
            remove.Visibility = state == State.Installed ? Visibility.Visible : Visibility.Collapsed;
            Get<TextBlock>("Subtitle").Text = selected == null ? "Install Discord first, then open this again" : "Choose where to install";
        }

        const string Check = "M 0,9 L 8,17 L 23,0";
        const string Cross = "M 0,0 L 17,17 M 17,0 L 0,17";
        const string Dots = "M 0,0 L 0.1,0 M 11,0 L 11.1,0 M 22,0 L 22.1,0";

        void Show(string mark, string title, string text, string yes, Action yesAction, string no, Action noAction, bool progress = false, bool error = false)
        {
            Get<System.Windows.Shapes.Path>("Mark").Data = Geometry.Parse(mark);
            Get<Ellipse>("MarkBg").Fill = error ? new SolidColorBrush(Color.FromRgb(0xE0, 0x35, 0x2B)) : (Brush)window.FindResource("Accent");
            Get<TextBlock>("DTitle").Text = title;
            Get<TextBlock>("DText").Text = text;
            SetButton("Yes", yes);
            SetButton("No", no);
            onYes = yesAction;
            onNo = noAction;

            Get<Grid>("Busy").Visibility = progress ? Visibility.Visible : Visibility.Collapsed;
            var move = (TranslateTransform)Get<Border>("BusyBar").RenderTransform;
            move.BeginAnimation(TranslateTransform.XProperty, progress ? new DoubleAnimation(0, 248, TimeSpan.FromMilliseconds(900)) { AutoReverse = true, RepeatBehavior = RepeatBehavior.Forever, EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut } } : null);

            var overlay = Get<Grid>("Overlay");
            if (overlay.Visibility != Visibility.Visible)
            {
                overlay.Visibility = Visibility.Visible;
                if (SystemParameters.ClientAreaAnimation)
                {
                    var scale = new ScaleTransform(1, 1);
                    Get<Border>("Dialog").RenderTransform = scale;
                    var pop = new DoubleAnimation(0.9, 1, TimeSpan.FromMilliseconds(320)) { EasingFunction = new BackEase { Amplitude = 0.4, EasingMode = EasingMode.EaseOut } };
                    scale.BeginAnimation(ScaleTransform.ScaleXProperty, pop);
                    scale.BeginAnimation(ScaleTransform.ScaleYProperty, pop);
                    overlay.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(180)));
                }
            }
            Get<Grid>("MainPage").IsEnabled = false;
            if (yes != null) Get<Button>("Yes").Focus();
        }

        void SetButton(string name, string text)
        {
            var button = Get<Button>(name);
            button.Content = text;
            button.Visibility = text == null ? Visibility.Collapsed : Visibility.Visible;
        }

        void Hide()
        {
            Get<Grid>("Overlay").Visibility = Visibility.Collapsed;
            Get<Grid>("MainPage").IsEnabled = true;
            onYes = onNo = null;
            Refresh();
        }

        void Start(bool install)
        {
            var branch = selected;
            if (branch == null) return;
            // Updates only replace files that Discord reads when it starts
            var isUpdate = install && Core.GetState(branch) == State.Installed;
            if (Core.IsRunning(branch) && !isUpdate)
            {
                Show(Dots, branch.Name + " is open", "It needs to close before anything can change. Calls will drop, and messages you haven't sent may be lost.",
                    "Close " + branch.Name, () => Work(branch, install, true), "Cancel", Hide);
                return;
            }
            Work(branch, install, false);
        }

        async void Work(Branch branch, bool install, bool close)
        {
            busy = true;
            Show(Dots, install ? "Installing" : "Uninstalling", "This only takes a moment.", null, null, null, null, true);
            string error = null;
            try
            {
                await Task.Run(() =>
                {
                    if (close) Core.CloseDiscord(branch);
                    if (install) Core.Install(branch);
                    else Core.Uninstall(branch);
                });
                await Task.Delay(500); // long enough to read
            }
            catch (Exception e) { error = e.Message; }
            busy = false;

            if (error != null) Show(Cross, "That didn't work", error, "Try again", () => Start(install), "Back", Hide, false, true);
            else if (install && Core.IsRunning(branch)) Show(Check, "Lainecord is updated", "Restart " + branch.Name + " to use the new version. Calls will drop when it restarts.", "Restart " + branch.Name, () => Restart(branch), "Later", Hide);
            else if (install) Show(Check, "Lainecord is ready", "Open " + branch.Name + " and look for Lainecord in its settings.", "Open " + branch.Name, () => { Core.Launch(branch); window.Close(); }, "Done", Hide);
            else Show(Check, "Lainecord is uninstalled", branch.Name + " is back to how it was. Your Lainecord settings were kept.", "Open " + branch.Name, () => { Core.Launch(branch); window.Close(); }, "Done", Hide);
        }

        async void Restart(Branch branch)
        {
            busy = true;
            Show(Dots, "Restarting", "This only takes a moment.", null, null, null, null, true);
            string error = null;
            try { await Task.Run(() => Core.CloseDiscord(branch)); }
            catch (Exception e) { error = e.Message; }
            busy = false;

            if (error != null) Show(Cross, "That didn't work", error, "Try again", () => Restart(branch), "Back", Hide, false, true);
            else { Core.Launch(branch); window.Close(); }
        }

        void ShowLicense()
        {
            var file = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "Lainecord-License.txt");
            File.WriteAllText(file, Core.ReadText("LICENSE.txt"));
            System.Diagnostics.Process.Start("notepad.exe", "\"" + file + "\"");
        }

        public static int Run() { return new Application().Run(new UI().window); }

        // Draws a page to a file without showing a window. Used to check the design
        public static int Render(string file, string page)
        {
            var ui = new UI();
            if (page == "running") ui.Show(Dots, "Discord is open", "It needs to close before anything can change. Calls will drop, and messages you haven't sent may be lost.", "Close Discord", null, "Cancel", null);
            if (page == "busy") ui.Show(Dots, "Installing", "This only takes a moment.", null, null, null, null, true);
            if (page == "done") ui.Show(Check, "Lainecord is ready", "Open Discord and look for Lainecord in its settings.", "Open Discord", null, "Done", null);
            if (page == "error") ui.Show(Cross, "That didn't work", "Discord could not be closed. Quit it from the system tray and try again.", "Try again", null, "Back", null, false, true);

            var root = ui.Get<Grid>("Root");
            foreach (var name in new[] { "Overlay" }) ui.Get<Grid>(name).BeginAnimation(UIElement.OpacityProperty, null);
            ui.window.Content = null;
            var host = new Border { Child = root, Width = ui.window.Width, Height = ui.window.Height, Resources = ui.window.Resources };
            System.Windows.Documents.TextElement.SetFontFamily(host, ui.window.FontFamily);
            System.Windows.Documents.TextElement.SetForeground(host, Brushes.White);
            var size = new Size(host.Width, host.Height);
            host.Measure(size);
            host.Arrange(new Rect(size));
            host.UpdateLayout();
            var bitmap = new RenderTargetBitmap((int)size.Width, (int)size.Height, 96, 96, PixelFormats.Pbgra32);
            bitmap.Render(host);
            var encoder = new PngBitmapEncoder();
            encoder.Frames.Add(BitmapFrame.Create(bitmap));
            using (var stream = File.Create(file)) encoder.Save(stream);
            return 0;
        }
    }
}
