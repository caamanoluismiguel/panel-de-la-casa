package casa.panel;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Abre el panel cuando la tablet termina de encender, y otra vez cuando se instala una versión nueva. */
public class AlEncender extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
            Guardia.revisar(ctx);
            Intent i = new Intent(ctx, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        }
    }
}
