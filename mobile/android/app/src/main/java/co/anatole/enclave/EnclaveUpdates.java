package co.anatole.enclave;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Exposes only a native settings dialog, never a generic HTTP or data bridge. */
@CapacitorPlugin(name = "EnclaveUpdates")
public class EnclaveUpdates extends Plugin {
    @PluginMethod
    public void openSettings(PluginCall call) {
        if (!(getActivity() instanceof MainActivity)) {
            call.reject("Update settings unavailable");
            return;
        }
        MainActivity activity = (MainActivity) getActivity();
        activity.runOnUiThread(() -> {
            activity.showUpdateSettings();
            call.resolve();
        });
    }
}
