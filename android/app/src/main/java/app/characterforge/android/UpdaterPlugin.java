package app.characterforge.android;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.annotation.RequiresApi;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "CharacterForgeUpdater")
public class UpdaterPlugin extends Plugin {

    private static final String TAG = "CharacterForgeUpdater";
    private static final String MANIFEST_URL =
        "https://github.com/mesheni/CharacterForge/releases/latest/download/update-manifest.json";
    private static final String SIGNATURE_URL =
        "https://github.com/mesheni/CharacterForge/releases/latest/download/update-manifest.sig";

    private static final int MAX_MANIFEST_BYTES = 512 * 1024;
    private static final int MAX_SIGNATURE_BYTES = 16 * 1024;
    private static final int TIMEOUT_MS = 20_000;
    private static final long PROGRESS_STEP_BYTES = 256 * 1024;
    private static final int BUFFER_SIZE = 64 * 1024;

    private static final Pattern ASSET_PATTERN = Pattern.compile("^[A-Za-z0-9._-]+$");
    private static final Pattern SHA256_PATTERN = Pattern.compile("^[0-9a-f]{64}$");

    private static final Set<String> ALLOWED_HOSTS = new HashSet<>(
        Arrays.asList("github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")
    );

    private final ExecutorService executor = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "characterforge-updater");
        thread.setDaemon(true);
        return thread;
    });

    /** Ранее скачанный и проверенный APK, готовый к установке. */
    private volatile File readyFile;

    @PluginMethod
    public void fetchManifest(final PluginCall call) {
        executor.execute(() -> {
            try {
                String manifest = readText(MANIFEST_URL, MAX_MANIFEST_BYTES, "Манифест обновления");
                String signature = readText(SIGNATURE_URL, MAX_SIGNATURE_BYTES, "Подпись обновления");
                JSObject result = new JSObject();
                result.put("manifest", manifest);
                result.put("signature", signature);
                resolveOnUiThread(call, result);
            } catch (Exception error) {
                rejectOnUiThread(call, describe(error));
            }
        });
    }

    @PluginMethod
    public void download(final PluginCall call) {
        final String assetUrl = call.getString("assetUrl");
        final String sha256 = call.getString("sha256");
        final String asset = call.getString("asset");
        final Long sizeValue = readLong(call, "size");
        final Long versionValue = readLong(call, "versionCode");

        if (assetUrl == null || sha256 == null || asset == null || sizeValue == null || versionValue == null) {
            rejectOnUiThread(call, "Не переданы обязательные параметры загрузки обновления");
            return;
        }
        if (!ASSET_PATTERN.matcher(asset).matches() || asset.equals(".") || asset.equals("..")) {
            rejectOnUiThread(call, "Недопустимое имя файла обновления");
            return;
        }
        if (!SHA256_PATTERN.matcher(sha256).matches()) {
            rejectOnUiThread(call, "Недопустимая контрольная сумма обновления");
            return;
        }
        if (sizeValue <= 0) {
            rejectOnUiThread(call, "Недопустимый размер файла обновления");
            return;
        }
        if (versionValue <= 0) {
            rejectOnUiThread(call, "Недопустимая версия файла обновления");
            return;
        }
        if (!isAllowedUrl(assetUrl)) {
            rejectOnUiThread(call, "Недопустимый адрес загрузки обновления");
            return;
        }

        final long expectedSize = sizeValue;
        final long expectedVersionCode = versionValue;

        executor.execute(() -> {
            File partFile = null;
            File targetFile = null;
            try {
                File updatesDir = new File(getContext().getCacheDir(), "updates");
                if (!updatesDir.isDirectory() && !updatesDir.mkdirs()) {
                    throw new UpdateFailure("Не удалось создать каталог обновлений");
                }
                readyFile = null;
                targetFile = new File(updatesDir, asset);
                partFile = new File(updatesDir, asset + ".part");
                deleteQuietly(partFile);
                deleteQuietly(targetFile);

                HttpURLConnection connection = openConnection(assetUrl, "Файл обновления");
                try (InputStream input = connection.getInputStream();
                     FileOutputStream output = new FileOutputStream(partFile)) {
                    MessageDigest digest = MessageDigest.getInstance("SHA-256");
                    long total = connection.getContentLengthLong();
                    if (total < 0) total = 0;
                    long received = 0;
                    long lastNotified = 0;
                    byte[] buffer = new byte[BUFFER_SIZE];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        received += read;
                        if (received > expectedSize) {
                            throw new UpdateFailure("Размер загруженного файла превышает ожидаемый");
                        }
                        output.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        if (received - lastNotified >= PROGRESS_STEP_BYTES) {
                            emitProgress(received, total);
                            lastNotified = received;
                        }
                    }
                    output.flush();
                    emitProgress(received, total);
                    String actual = toHex(digest.digest());
                    if (!actual.equals(sha256)) {
                        throw new UpdateFailure("Загруженный файл повреждён (несовпадение SHA-256)");
                    }
                } finally {
                    connection.disconnect();
                }

                validateApk(partFile, expectedVersionCode);

                if (!partFile.renameTo(targetFile)) {
                    copyFile(partFile, targetFile);
                    deleteQuietly(partFile);
                }
                if (!targetFile.isFile() || targetFile.length() == 0) {
                    throw new UpdateFailure("Не удалось сохранить файл обновления");
                }
                readyFile = targetFile;

                JSObject result = new JSObject();
                result.put("path", targetFile.getAbsolutePath());
                resolveOnUiThread(call, result);
            } catch (Exception error) {
                deleteQuietly(partFile);
                deleteQuietly(targetFile);
                readyFile = null;
                rejectOnUiThread(call, describe(error));
            }
        });
    }

    @PluginMethod
    public void install(final PluginCall call) {
        final File file = readyFile;
        if (file == null || !file.isFile()) {
            rejectOnUiThread(call, "Обновление ещё не загружено");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            rejectOnUiThread(call, "Окно приложения недоступно");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                Context context = getContext();
                Uri uri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    file
                );
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                JSObject result = new JSObject();
                result.put("launched", true);
                call.resolve(result);
            } catch (ActivityNotFoundException error) {
                call.reject("На этом устройстве не удалось открыть установщик пакетов");
            } catch (Exception error) {
                call.reject("Не удалось запустить установку обновления: " + describe(error));
            }
        });
    }

    private void validateApk(File apkFile, long expectedVersionCode) throws IOException, NoSuchAlgorithmException {
        PackageManager packageManager = getContext().getPackageManager();
        int flags = signatureFlags();
        String packageName = getContext().getPackageName();

        PackageInfo apkInfo = packageManager.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);
        if (apkInfo == null) {
            throw new UpdateFailure("Не удалось прочитать APK-файл обновления");
        }
        if (!packageName.equals(apkInfo.packageName)) {
            throw new UpdateFailure("APK-файл принадлежит другому приложению");
        }

        long apkVersionCode = readVersionCode(apkInfo);
        PackageInfo installedInfo;
        try {
            installedInfo = packageManager.getPackageInfo(packageName, flags);
        } catch (PackageManager.NameNotFoundException error) {
            throw new UpdateFailure("Установленное приложение не найдено");
        }
        long installedVersionCode = readVersionCode(installedInfo);
        if (apkVersionCode <= installedVersionCode) {
            throw new UpdateFailure("Версия APK не новее установленной");
        }
        if (apkVersionCode != expectedVersionCode) {
            throw new UpdateFailure(
                "Версия APK (" + apkVersionCode + ") не совпадает с ожидаемой (" + expectedVersionCode + ")"
            );
        }

        Set<String> apkCerts = certificateHashes(signaturesOf(apkInfo));
        Set<String> installedCerts = certificateHashes(signaturesOf(installedInfo));
        if (apkCerts == null || installedCerts == null || apkCerts.isEmpty() || !apkCerts.equals(installedCerts)) {
            throw new UpdateFailure("Подпись APK не совпадает с установленным приложением");
        }
    }

    private static int signatureFlags() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : PackageManager.GET_SIGNATURES;
    }

    private static long readVersionCode(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return readLongVersionCode(info);
        }
        return info.versionCode;
    }

    @RequiresApi(Build.VERSION_CODES.P)
    private static long readLongVersionCode(PackageInfo info) {
        return info.getLongVersionCode();
    }

    private static Signature[] signaturesOf(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return apkSignatures(info);
        }
        return info.signatures;
    }

    @RequiresApi(Build.VERSION_CODES.P)
    private static Signature[] apkSignatures(PackageInfo info) {
        SigningInfo signingInfo = info.signingInfo;
        return signingInfo == null ? null : signingInfo.getApkContentsSigners();
    }

    private static Set<String> certificateHashes(Signature[] signatures) throws NoSuchAlgorithmException {
        if (signatures == null) {
            return null;
        }
        Set<String> hashes = new TreeSet<>();
        for (Signature signature : signatures) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            hashes.add(toHex(digest.digest(signature.toByteArray())));
        }
        return hashes;
    }

    private HttpURLConnection openConnection(String url, String label) throws IOException {
        if (!isAllowedUrl(url)) {
            throw new UpdateFailure("Недопустимый адрес: " + label);
        }
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setInstanceFollowRedirects(true);
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS);
        connection.setUseCaches(false);
        connection.connect();
        int code = connection.getResponseCode();
        if (code < 200 || code >= 300) {
            connection.disconnect();
            throw new UpdateFailure(label + ": сервер вернул HTTP " + code);
        }
        if (!isAllowedUrl(connection.getURL().toString())) {
            connection.disconnect();
            throw new UpdateFailure("Недопустимый адрес после редиректа: " + label);
        }
        return connection;
    }

    private String readText(String url, int maxBytes, String label) throws IOException {
        HttpURLConnection connection = openConnection(url, label);
        try (InputStream input = connection.getInputStream()) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int read;
            int total = 0;
            while ((read = input.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new UpdateFailure(label + " слишком большой");
                }
                output.write(buffer, 0, read);
            }
            return output.toString("UTF-8");
        } finally {
            connection.disconnect();
        }
    }

    /** Capacitor отдаёт числа из JS как Integer/Double, поэтому getLong() непригоден. */
    private static Long readLong(PluginCall call, String name) {
        Object value = call.getData().opt(name);
        if (!(value instanceof Number)) {
            return null;
        }
        double parsed = ((Number) value).doubleValue();
        if (Double.isNaN(parsed) || Double.isInfinite(parsed) || parsed != Math.rint(parsed)) {
            return null;
        }
        if (parsed < Long.MIN_VALUE || parsed > Long.MAX_VALUE) {
            return null;
        }
        return (long) parsed;
    }

    private static boolean isAllowedUrl(String value) {
        try {
            URI uri = new URI(value);
            if (!"https".equalsIgnoreCase(uri.getScheme())) {
                return false;
            }
            String host = uri.getHost();
            return host != null && ALLOWED_HOSTS.contains(host.toLowerCase(Locale.ROOT));
        } catch (Exception error) {
            return false;
        }
    }

    private void emitProgress(final long received, final long total) {
        final JSObject data = new JSObject();
        data.put("received", received);
        data.put("total", total);
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> notifyListeners("progress", data));
        } else {
            notifyListeners("progress", data);
        }
    }

    private void resolveOnUiThread(final PluginCall call, final JSObject data) {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> call.resolve(data));
        } else {
            call.resolve(data);
        }
    }

    private void rejectOnUiThread(final PluginCall call, final String message) {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> call.reject(message));
        } else {
            call.reject(message);
        }
    }

    private static void copyFile(File source, File target) throws IOException {
        try (InputStream input = new FileInputStream(source);
             FileOutputStream output = new FileOutputStream(target)) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = input.read(buffer)) != -1) {
                output.write(buffer, 0, read);
            }
        }
    }

    private static void deleteQuietly(File file) {
        if (file != null && file.exists() && !file.delete()) {
            Log.w(TAG, "Не удалось удалить файл " + file.getAbsolutePath());
        }
    }

    private static String toHex(byte[] bytes) {
        StringBuilder builder = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) {
            builder.append(Character.forDigit((value >> 4) & 0xF, 16));
            builder.append(Character.forDigit(value & 0xF, 16));
        }
        return builder.toString();
    }

    private static String describe(Exception error) {
        String message = error.getMessage();
        if (message == null || message.isEmpty()) {
            return "Не удалось выполнить операцию обновления";
        }
        return message;
    }

    private static final class UpdateFailure extends IOException {
        UpdateFailure(String message) {
            super(message);
        }
    }
}
