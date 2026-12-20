package co.anatole.enclave;

import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.appcompat.app.AlertDialog;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    static final String UPDATE_PREFS = "enclave_updates";
    static final String CHECK_AT_LAUNCH = "check_at_launch";
    private static final String LAST_ATTEMPT = "last_attempt";
    private static final long DAY_MS = 24 * 60 * 60 * 1000L;
    private SharedPreferences updatePreferences;
    private boolean updateRunning;
    private boolean settingsOpen;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(EnclaveFiles.class);
        registerPlugin(EnclaveUpdates.class);
        super.onCreate(savedInstanceState);
        if (getBridge() == null) return;
        WebSettings settings = getBridge().getWebView().getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // Keep the crypto WebView offline even though the native update checker has INTERNET.
        // Capacitor serves bundled localhost assets via request interception, not a network server.
        settings.setBlockNetworkLoads(true);
        updatePreferences = getSharedPreferences(UPDATE_PREFS, MODE_PRIVATE);
        checkForUpdates(false);
    }

    private boolean alive() { return !isFinishing() && !isDestroyed(); }

    void showUpdateSettings() {
        if (!alive() || updatePreferences == null || settingsOpen) return;
        settingsOpen = true;
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("Enclave updates")
            .setMultiChoiceItems(new String[] { "Check for updates at launch" },
                new boolean[] { updatePreferences.getBoolean(CHECK_AT_LAUNCH, true) },
                (d, which, checked) -> updatePreferences.edit().putBoolean(CHECK_AT_LAUNCH, checked).apply())
            .setPositiveButton("Check now", (d, which) -> checkForUpdates(true))
            .setNegativeButton("Close", null)
            .create();
        dialog.setOnDismissListener(d -> settingsOpen = false);
        dialog.show();
    }

    private void checkForUpdates(boolean manual) {
        if (!alive() || updatePreferences == null) return;
        if (updateRunning) {
            if (manual) message("An update check is already in progress.");
            return;
        }
        long now = System.currentTimeMillis();
        long last = updatePreferences.getLong(LAST_ATTEMPT, 0);
        if (!manual && (!updatePreferences.getBoolean(CHECK_AT_LAUNCH, true)
                || (last > 0 && now >= last && now - last < DAY_MS))) return;
        final String version;
        try {
            version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            if (manual) message("Unable to determine the installed version.");
            return;
        }
        updatePreferences.edit().putLong(LAST_ATTEMPT, now).apply();
        updateRunning = true;
        new Thread(() -> {
            AndroidReleaseCheck.Release release = null;
            boolean failed = false;
            try { release = AndroidReleaseCheck.check(version); }
            catch (Exception e) { failed = true; }
            final AndroidReleaseCheck.Release result = release;
            final boolean error = failed;
            runOnUiThread(() -> {
                updateRunning = false;
                if (!alive() || (!manual && (!updatePreferences.getBoolean(CHECK_AT_LAUNCH, true) || settingsOpen))) return;
                if (error) {
                    if (manual) message("Unable to check for updates. You can try again later.");
                } else if (result != null) {
                    new AlertDialog.Builder(this)
                        .setTitle("Enclave update available")
                        .setMessage("Enclave Android " + result.version + " is available. Download the signed APK from GitHub Releases. Enclave will not install it automatically.")
                        .setPositiveButton("Open GitHub release", (d, which) -> {
                            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(result.url))); }
                            catch (android.content.ActivityNotFoundException e) { message("No browser is available."); }
                        })
                        .setNegativeButton("Later", null)
                        .show();
                } else if (manual) message("You are using the latest available Android release.");
            });
        }, "enclave-update-check").start();
    }

    private void message(String text) {
        if (alive()) new AlertDialog.Builder(this).setTitle("Enclave updates")
            .setMessage(text).setPositiveButton("OK", null).show();
    }
}
