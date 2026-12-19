package co.anatole.enclave;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.UUID;

/** Writes solely to a document explicitly created by the Android system picker. */
@CapacitorPlugin(name = "EnclaveFiles")
public class EnclaveFiles extends Plugin {
    private static final int CHUNK = 256 * 1024;
    private OutputStream output;
    private Uri destination;
    private String session;
    private boolean picking;
    private long expected, written;

    @PluginMethod
    public synchronized void begin(PluginCall call) {
        if (picking || output != null) { call.reject("A save is already in progress"); return; }
        String name = call.getString("name", "download");
        if (name.isEmpty() || name.length() > 240 || name.contains("/") || name.contains("\\") || name.equals(".") || name.equals("..")) {
            call.reject("Invalid filename"); return;
        }
        try {
            expected = Long.parseLong(call.getString("size", "-1"));
            if (expected < 0) throw new IllegalArgumentException();
        } catch (IllegalArgumentException ex) { call.reject("Invalid file size"); return; }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/octet-stream");
        intent.putExtra(Intent.EXTRA_TITLE, name);
        intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        picking = true;
        try { startActivityForResult(call, intent, "documentCreated"); }
        catch (Exception ex) { picking = false; call.reject("Could not open the system save dialog"); }
    }

    @ActivityCallback
    private synchronized void documentCreated(PluginCall call, ActivityResult result) {
        picking = false;
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject response = new JSObject(); response.put("cancelled", true); call.resolve(response); return;
        }
        Uri uri = data.getData();
        if (!"content".equals(uri.getScheme())) { call.reject("Unsupported document provider"); return; }
        try {
            destination = uri;
            output = getContext().getContentResolver().openOutputStream(uri, "w");
            if (output == null) throw new java.io.IOException();
            written = 0; session = UUID.randomUUID().toString();
            JSObject response = new JSObject(); response.put("id", session); call.resolve(response);
        } catch (Exception ex) { clear(true); call.reject("Could not open the selected document"); }
    }

    private boolean authorized(PluginCall call) {
        return output != null && session != null && session.equals(call.getString("id"));
    }

    @PluginMethod
    public synchronized void write(PluginCall call) {
        if (!authorized(call)) { call.reject("No matching save session"); return; }
        String encoded = call.getString("data", "");
        if (encoded.isEmpty() || encoded.length() > 4 * ((CHUNK + 2) / 3)) { clear(true); call.reject("Invalid chunk"); return; }
        byte[] bytes = null;
        try {
            bytes = Base64.decode(encoded, Base64.NO_WRAP);
            if (bytes.length == 0 || bytes.length > CHUNK || bytes.length > expected - written) throw new IllegalArgumentException();
            output.write(bytes); written += bytes.length; call.resolve();
        } catch (Exception ex) { clear(true); call.reject("Could not write the file"); }
        finally { if (bytes != null) Arrays.fill(bytes, (byte) 0); }
    }

    @PluginMethod
    public synchronized void finish(PluginCall call) {
        if (!authorized(call)) { call.reject("No matching save session"); return; }
        if (written != expected) { clear(true); call.reject("Incomplete file"); return; }
        try { output.close(); output = null; clear(false); call.resolve(); }
        catch (Exception ex) { clear(true); call.reject("Could not finalize the file"); }
    }

    @PluginMethod
    public synchronized void abort(PluginCall call) {
        if (authorized(call)) clear(true);
        call.resolve();
    }

    private void clear(boolean discard) {
        if (output != null) try { output.close(); } catch (Exception ignored) {}
        output = null;
        // ACTION_CREATE_DOCUMENT creates a new file, never overwriting an existing one.
        if (discard && destination != null) try { DocumentsContract.deleteDocument(getContext().getContentResolver(), destination); } catch (Exception ignored) {}
        destination = null; session = null; expected = written = 0;
    }

    @Override protected synchronized void handleOnDestroy() { clear(true); }
}
