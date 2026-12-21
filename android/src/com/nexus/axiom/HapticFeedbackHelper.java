package com.nexus.axiom;

import android.content.Context;
import android.os.Build;
import android.os.Vibrator;

public class HapticFeedbackHelper {

    private final Vibrator vibrator;

    public HapticFeedbackHelper(Context context) {
        this.vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    public void trigger(String type) {
        if (vibrator == null || !vibrator.hasVibrator()) {
            return;
        }

        try {
            if ("light".equalsIgnoreCase(type) || "click".equalsIgnoreCase(type)) {
                vibrateMillis(15);
            } else if ("medium".equalsIgnoreCase(type)) {
                vibrateMillis(35);
            } else if ("heavy".equalsIgnoreCase(type)) {
                vibrateMillis(65);
            } else if ("success".equalsIgnoreCase(type)) {
                vibratePattern(new long[]{0, 20, 50, 25});
            } else if ("warning".equalsIgnoreCase(type)) {
                vibratePattern(new long[]{0, 30, 60, 45});
            } else if ("error".equalsIgnoreCase(type)) {
                vibratePattern(new long[]{0, 40, 50, 40, 50, 60});
            } else {
                vibrateMillis(20);
            }
        } catch (Exception ignored) {
        }
    }

    private void vibrateMillis(long millis) {
        try {
            vibrator.vibrate(millis);
        } catch (Exception ignored) {
        }
    }

    private void vibratePattern(long[] pattern) {
        try {
            vibrator.vibrate(pattern, -1);
        } catch (Exception ignored) {
        }
    }
}
