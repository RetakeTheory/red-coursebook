package net.reshi.redcoursebook;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.List;

public final class CoursebookActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int CREATE_BOOK = 701;
    private FrameLayout frame;
    private WebView book;
    private String pendingExport;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        frame = new FrameLayout(this);
        try {
            book = new WebView(this);
        } catch (RuntimeException unavailable) {
            showRendererSettings();
            return;
        }
        frame.addView(book);
        setContentView(frame);
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets occupied = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                view.setPadding(occupied.left, occupied.top, occupied.right, occupied.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        applyAppearance(dark);
        frame.requestApplyInsets();
        WebSettings settings = book.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        if (Build.VERSION.SDK_INT >= 29 && Build.VERSION.SDK_INT < 33) {
            settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        }
        book.setWebViewClient(new BookClient());
        book.addJavascriptInterface(new Appearance(), "CoursebookAppearance");
        book.addJavascriptInterface(new Export(), "CoursebookExport");
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        book.loadUrl("https://" + HOST + "/book/index.html?theme=" + (dark ? "dark" : "light"));
    }

    private void showRendererSettings() {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(android.view.Gravity.CENTER_VERTICAL);
        int padding = (int) (24 * getResources().getDisplayMetrics().density);
        panel.setPadding(padding, padding, padding, padding);
        TextView title = new TextView(this);
        title.setText("系统网页组件暂时不可用");
        title.setTextSize(22);
        TextView detail = new TextView(this);
        detail.setText("请在系统设置中启用网页组件，然后回到红课题本重试。");
        detail.setPadding(0, padding / 2, 0, padding);
        Button settings = new Button(this);
        settings.setText("打开应用设置");
        Intent apps = new Intent(android.provider.Settings.ACTION_APPLICATION_SETTINGS);
        settings.setOnClickListener(view -> startActivity(apps));
        Button retry = new Button(this);
        retry.setText("重试");
        retry.setOnClickListener(view -> recreate());
        panel.addView(title);
        panel.addView(detail);
        if (apps.resolveActivity(getPackageManager()) != null) panel.addView(settings);
        panel.addView(retry);
        setContentView(panel);
    }

    private void applyAppearance(boolean dark) {
        int surface = dark ? Color.rgb(34, 35, 43) : Color.WHITE;
        frame.setBackgroundColor(surface);
        book.setBackgroundColor(dark ? Color.rgb(25, 26, 32) : Color.rgb(246, 247, 250));
        Window window = getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) window.setNavigationBarContrastEnforced(false);
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        if (!dark) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        window.getDecorView().setSystemUiVisibility(flags);
    }

    private final class Appearance {
        @JavascriptInterface public void setDark(boolean dark) {
            runOnUiThread(() -> { if (!isDestroyed()) applyAppearance(dark); });
        }
    }

    private void exportError() {
        Toast.makeText(this, "没能保存，再试一次吧。", Toast.LENGTH_SHORT).show();
    }

    // Use the system picker. The WebView never receives a storage path or URI.
    private final class Export {
        @JavascriptInterface public void save(String name, String format, String base64) {
            if (name == null || base64 == null || base64.length() > 8 * 1024 * 1024
                    || !("docx".equals(format) || "md".equals(format))) return;
            runOnUiThread(() -> {
                if (isDestroyed() || pendingExport != null) return;
                pendingExport = base64;
                Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("md".equals(format) ? "text/markdown" :
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
                    .putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(create, CREATE_BOOK);
                } catch (RuntimeException unavailable) {
                    pendingExport = null;
                    exportError();
                }
            });
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != CREATE_BOOK) return;
        String payload = pendingExport;
        pendingExport = null;
        if (resultCode != RESULT_OK) return;
        Uri target = data == null ? null : data.getData();
        if (payload == null || target == null || !"content".equals(target.getScheme())) {
            exportError();
            return;
        }
        new Thread(() -> {
            try (OutputStream out = getContentResolver().openOutputStream(target, "wt")) {
                if (out == null) throw new IOException();
                out.write(Base64.decode(payload, Base64.NO_WRAP));
            } catch (IOException | RuntimeException failure) {
                runOnUiThread(this::exportError);
            }
        }).start();
    }

    private class BookClient extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            List<String> path = uri.getPathSegments();
            if ("GET".equals(request.getMethod()) && "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority())
                    && path.size() == 2 && "book".equals(path.get(0)) && path.get(1).matches("[A-Za-z0-9_-]+[.][A-Za-z0-9]+")) {
                String name = path.get(1);
                try {
                    InputStream data = getAssets().open(name);
                    String type = mimeType(name);
                    boolean binary = type.startsWith("image/") || type.startsWith("font/");
                    return new WebResourceResponse(type, binary ? null : "UTF-8", data);
                } catch (IOException ignored) { /* Missing entries receive the same local 404. */ }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String mimeType(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".js")) return "application/javascript";
        if (name.endsWith(".json")) return "application/json";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".woff2")) return "font/woff2";
        if (name.endsWith(".jpg")) return "image/jpeg";
        if (name.endsWith(".png")) return "image/png";
        return "text/plain";
    }

    private void handleBack() {
        if (book == null) { finish(); return; }
        book.evaluateJavascript("typeof window.redbookBack === 'function' && window.redbookBack()", result -> {
            if (!"true".equals(result) && !isFinishing()) finish();
        });
    }
    @Override public void onBackPressed() { handleBack(); }
    @Override protected void onPause() { if (book != null) book.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (book != null) book.onResume(); }
    @Override protected void onDestroy() {
        if (book != null) {
            book.removeJavascriptInterface("CoursebookAppearance");
            book.removeJavascriptInterface("CoursebookExport");
            frame.removeView(book);
            book.destroy();
        }
        super.onDestroy();
    }
}
