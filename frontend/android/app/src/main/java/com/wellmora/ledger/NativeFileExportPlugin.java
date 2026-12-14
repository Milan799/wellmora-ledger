package com.wellmora.ledger;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.MimeTypeMap;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "NativeFileExport")
public class NativeFileExportPlugin extends Plugin {

    private String sanitizeFilename(String rawName) {
        String name = (rawName == null || rawName.trim().isEmpty())
                ? "wellmora_export.xls"
                : rawName.trim();
        name = new File(name).getName();
        name = name.replaceAll("[\\\\/:*?\"<>|]", "_");
        if (name.isEmpty() || ".".equals(name) || "..".equals(name)) {
            name = "wellmora_export.xls";
        }
        return name;
    }

    private String cleanMimeType(String mimeType, String filename) {
        String clean = mimeType == null ? "" : mimeType.split(";")[0].trim();
        if (!clean.isEmpty()) {
            return clean;
        }
        String lower = filename.toLowerCase();
        if (lower.endsWith(".xls")) return "application/vnd.ms-excel";
        if (lower.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if (lower.endsWith(".csv")) return "text/csv";
        if (lower.endsWith(".pdf")) return "application/pdf";
        return "application/octet-stream";
    }

    private String resolveMediaStoreMime(String filename, String cleanMime) {
        String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(cleanMime);
        if (ext != null && !ext.isEmpty()) {
            return cleanMime;
        }
        if (filename.toLowerCase().endsWith(".csv")) {
            String commaMime = "text/comma-separated-values";
            String commaExt = MimeTypeMap.getSingleton().getExtensionFromMimeType(commaMime);
            if (commaExt != null && !commaExt.isEmpty()) {
                return commaMime;
            }
        }
        return "application/octet-stream";
    }

    private File getUniqueFile(File dir, String filename) {
        File target = new File(dir, filename);
        if (!target.exists()) {
            return target;
        }
        String baseName = filename;
        String ext = "";
        int dotIdx = filename.lastIndexOf('.');
        if (dotIdx > 0) {
            baseName = filename.substring(0, dotIdx);
            ext = filename.substring(dotIdx);
        }
        int counter = 1;
        while (target.exists() && counter < 1000) {
            target = new File(dir, baseName + " (" + counter + ")" + ext);
            counter++;
        }
        return target;
    }

    private File getCachedExportFile(Context context, String filename) {
        File exportsDir = new File(context.getCacheDir(), "exports");
        if (!exportsDir.exists()) {
            exportsDir.mkdirs();
        }
        return new File(exportsDir, filename);
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        final String safeFilename = sanitizeFilename(call.getString("filename"));
        final String cleanMime = cleanMimeType(call.getString("mimeType"), safeFilename);
        final String base64Data = call.getString("base64Data");
        final String textData = call.getString("textData");

        final byte[] bytes;
        try {
            if (base64Data != null && !base64Data.isEmpty()) {
                String payload = base64Data;
                int commaIdx = payload.indexOf(',');
                if (payload.startsWith("data:") && commaIdx != -1) {
                    payload = payload.substring(commaIdx + 1);
                }
                bytes = Base64.decode(payload, Base64.DEFAULT);
            } else if (textData != null) {
                bytes = textData.getBytes(StandardCharsets.UTF_8);
            } else {
                call.reject("No file content provided.");
                return;
            }
        } catch (Exception e) {
            call.reject("Failed to decode export content: " + e.getMessage(), e);
            return;
        }

        new Thread(() -> {
            Context context = getContext();
            try {
                // 1. Always write a cached copy so FileProvider Open/Share works reliably
                File cacheFile = getCachedExportFile(context, safeFilename);
                try (FileOutputStream fos = new FileOutputStream(cacheFile)) {
                    fos.write(bytes);
                    fos.flush();
                }

                boolean savedToPublicDownloads = false;
                String savedLocation = cacheFile.getAbsolutePath();
                String savedUri = "";

                // 2. Save to device Downloads folder
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = context.getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeFilename);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, resolveMediaStoreMime(safeFilename, cleanMime));
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                    Uri itemUri = null;
                    try {
                        itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    } catch (IllegalArgumentException mimeErr) {
                        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream");
                        itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    }

                    if (itemUri != null) {
                        try (OutputStream out = resolver.openOutputStream(itemUri)) {
                            if (out == null) {
                                throw new Exception("Unable to open Downloads output stream");
                            }
                            out.write(bytes);
                            out.flush();
                        }
                        ContentValues doneValues = new ContentValues();
                        doneValues.put(MediaStore.MediaColumns.IS_PENDING, 0);
                        resolver.update(itemUri, doneValues, null, null);

                        savedToPublicDownloads = true;
                        savedLocation = "Downloads/" + safeFilename;
                        savedUri = itemUri.toString();
                    }
                } else {
                    boolean hasLegacyWrite = ContextCompat.checkSelfPermission(
                            context, Manifest.permission.WRITE_EXTERNAL_STORAGE
                    ) == PackageManager.PERMISSION_GRANTED;

                    File targetDir = hasLegacyWrite
                            ? Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                            : context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);

                    if (targetDir != null) {
                        if (!targetDir.exists()) {
                            targetDir.mkdirs();
                        }
                        File outFile = getUniqueFile(targetDir, safeFilename);
                        try (FileOutputStream fos = new FileOutputStream(outFile)) {
                            fos.write(bytes);
                            fos.flush();
                        }
                        MediaScannerConnection.scanFile(
                                context,
                                new String[]{outFile.getAbsolutePath()},
                                new String[]{cleanMime},
                                null
                        );
                        savedToPublicDownloads = hasLegacyWrite;
                        savedLocation = hasLegacyWrite
                                ? "Downloads/" + outFile.getName()
                                : outFile.getAbsolutePath();
                        savedUri = Uri.fromFile(outFile).toString();
                    }
                }

                JSObject ret = new JSObject();
                ret.put("success", true);
                ret.put("filename", safeFilename);
                ret.put("mimeType", cleanMime);
                ret.put("savedToDownloads", savedToPublicDownloads);
                ret.put("location", savedLocation);
                ret.put("uri", savedUri);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Could not save exported file: " + e.getMessage(), e);
            }
        }).start();
    }

    @PluginMethod
    public void openFile(PluginCall call) {
        String safeFilename = sanitizeFilename(call.getString("filename"));
        String cleanMime = cleanMimeType(call.getString("mimeType"), safeFilename);
        Context context = getContext();
        File cacheFile = getCachedExportFile(context, safeFilename);

        if (!cacheFile.exists()) {
            call.reject("Exported file not found.");
            return;
        }

        try {
            Uri contentUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    cacheFile
            );

            Intent viewIntent = new Intent(Intent.ACTION_VIEW);
            viewIntent.setDataAndType(contentUri, cleanMime);
            viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

            try {
                getActivity().startActivity(viewIntent);
                JSObject ret = new JSObject();
                ret.put("opened", true);
                call.resolve(ret);
            } catch (ActivityNotFoundException noViewer) {
                // Fallback to share sheet if no spreadsheet/document viewer app is installed
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType(cleanMime);
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeFilename);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(shareIntent, "Open or Share " + safeFilename);
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(chooser);

                JSObject ret = new JSObject();
                ret.put("opened", false);
                ret.put("shared", true);
                call.resolve(ret);
            }
        } catch (Exception e) {
            call.reject("Unable to open file: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        String safeFilename = sanitizeFilename(call.getString("filename"));
        String cleanMime = cleanMimeType(call.getString("mimeType"), safeFilename);
        Context context = getContext();
        File cacheFile = getCachedExportFile(context, safeFilename);

        if (!cacheFile.exists()) {
            call.reject("Exported file not found.");
            return;
        }

        try {
            Uri contentUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    cacheFile
            );

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType(cleanMime);
            shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeFilename);
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(shareIntent, "Share " + safeFilename);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(chooser);

            JSObject ret = new JSObject();
            ret.put("shared", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Unable to share file: " + e.getMessage(), e);
        }
    }
}
