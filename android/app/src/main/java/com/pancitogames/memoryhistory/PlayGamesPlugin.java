package com.pancitogames.memoryhistory;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.games.AuthenticationResult;
import com.google.android.gms.games.GamesClientStatusCodes;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.PlayGamesSdk;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import com.google.android.gms.tasks.Task;
import java.nio.charset.StandardCharsets;

/**
 * Google Play Games for the game's saved game (src/lib/playGames.ts plugs it into src/lib/googleDrive.ts):
 * sign in with the phone's Google account, and keep one Saved Games snapshot, "memory-history",
 * holding the save file as JSON text. No account of our own: the player's Google account is
 * theirs, and the save lives in their Play Games data.
 *
 * Until the Play Games project id is set (res/values/games.xml), every method answers
 * "unavailable" and the game does not offer it.
 */
@CapacitorPlugin(name = "PlayGames")
public class PlayGamesPlugin extends Plugin {

    private static final String SNAPSHOT = "memory-history";
    private boolean started = false;

    /** The Play Games project id is set, so the SDK can run. */
    private boolean configured() {
        int id = getContext().getResources().getIdentifier("game_services_project_id", "string", getContext().getPackageName());
        if (id == 0) return false;
        String value = getContext().getString(id).trim();
        return !value.isEmpty() && value.matches("\\d+");
    }

    private boolean start() {
        if (!configured()) return false;
        if (!started) {
            PlayGamesSdk.initialize(getContext());
            started = true;
        }
        return true;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", start());
        call.resolve(result);
    }

    /** Signed in already (Play Games signs in by itself when it can), without asking. */
    @PluginMethod
    public void isAuthenticated(PluginCall call) {
        if (!start()) {
            call.reject("unavailable");
            return;
        }
        answer(call, PlayGames.getGamesSignInClient(getActivity()).isAuthenticated());
    }

    /** Ask the player to sign in: Google's own account picker. */
    @PluginMethod
    public void signIn(PluginCall call) {
        if (!start()) {
            call.reject("unavailable");
            return;
        }
        answer(call, PlayGames.getGamesSignInClient(getActivity()).signIn());
    }

    private void answer(PluginCall call, Task<AuthenticationResult> task) {
        task.addOnCompleteListener(done -> {
            boolean signedIn = done.isSuccessful() && done.getResult() != null && done.getResult().isAuthenticated();
            if (!signedIn) {
                JSObject result = new JSObject();
                result.put("signedIn", false);
                call.resolve(result);
                return;
            }
            PlayGames.getPlayersClient(getActivity()).getCurrentPlayer().addOnCompleteListener(player -> {
                JSObject result = new JSObject();
                result.put("signedIn", true);
                if (player.isSuccessful() && player.getResult() != null) result.put("name", player.getResult().getDisplayName());
                call.resolve(result);
            });
        });
    }

    /** The saved game's text, or nothing if there is none yet. */
    @PluginMethod
    public void load(PluginCall call) {
        if (!start()) {
            call.reject("unavailable");
            return;
        }
        snapshots().open(SNAPSHOT, true, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED).addOnCompleteListener(task -> {
            if (!task.isSuccessful() || task.getResult() == null || task.getResult().getData() == null) {
                call.reject("load failed", task.getException());
                return;
            }
            Snapshot snapshot = task.getResult().getData();
            try {
                byte[] bytes = snapshot.getSnapshotContents().readFully();
                JSObject result = new JSObject();
                result.put("data", bytes == null || bytes.length == 0 ? null : new String(bytes, StandardCharsets.UTF_8));
                snapshots().discardAndClose(snapshot);
                call.resolve(result);
            } catch (Exception error) {
                snapshots().discardAndClose(snapshot);
                call.reject("load failed", error);
            }
        });
    }

    /** Write the saved game's text over the cloud copy. */
    @PluginMethod
    public void save(PluginCall call) {
        String data = call.getString("data");
        String description = call.getString("description", "Memory History");
        if (data == null) {
            call.reject("no data");
            return;
        }
        if (!start()) {
            call.reject("unavailable");
            return;
        }
        snapshots().open(SNAPSHOT, true, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED).addOnCompleteListener(task -> {
            if (!task.isSuccessful() || task.getResult() == null || task.getResult().getData() == null) {
                call.reject("save failed", task.getException());
                return;
            }
            Snapshot snapshot = task.getResult().getData();
            snapshot.getSnapshotContents().writeBytes(data.getBytes(StandardCharsets.UTF_8));
            SnapshotMetadataChange change = new SnapshotMetadataChange.Builder().setDescription(description).build();
            snapshots().commitAndClose(snapshot, change).addOnCompleteListener(committed -> {
                if (committed.isSuccessful()) call.resolve();
                else call.reject("save failed", committed.getException());
            });
        });
    }

    /** Delete the cloud copy ("Erase all my data"). */
    @PluginMethod
    public void remove(PluginCall call) {
        if (!start()) {
            call.reject("unavailable");
            return;
        }
        snapshots().open(SNAPSHOT, false, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED).addOnCompleteListener(task -> {
            if (!task.isSuccessful() || task.getResult() == null || task.getResult().getData() == null) {
                // Nothing saved in the cloud: nothing to delete. Any other failure (offline, say)
                // is a failure: the game then deletes nothing and tells the player.
                Exception error = task.getException();
                boolean none = error instanceof ApiException && ((ApiException) error).getStatusCode() == GamesClientStatusCodes.SNAPSHOT_NOT_FOUND;
                if (none) call.resolve();
                else call.reject("delete failed", error);
                return;
            }
            Snapshot snapshot = task.getResult().getData();
            snapshots().delete(snapshot.getMetadata()).addOnCompleteListener(deleted -> {
                if (deleted.isSuccessful()) call.resolve();
                else call.reject("delete failed", deleted.getException());
            });
        });
    }

    private SnapshotsClient snapshots() {
        return PlayGames.getSnapshotsClient(getActivity());
    }
}
