package expo.modules.notificacoes

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * 07/12 — blocos da Central de Controle da HyperOS (e de qualquer Android): "Falar com a Ely" abre o
 * app já ouvindo (com a chave dos atalhos, a mesma do widget — um link de fora não liga o microfone),
 * e "Abrir no PC" acorda o ELYSIUM do PC.
 */
abstract class BlocoDoElysium : TileService() {
  abstract fun endereco(): String

  override fun onStartListening() {
    super.onStartListening()
    qsTile?.apply { state = Tile.STATE_INACTIVE; updateTile() }
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  override fun onClick() {
    super.onClick()
    val i = Intent(Intent.ACTION_VIEW, Uri.parse(endereco())).setPackage(packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (Build.VERSION.SDK_INT >= 34) {
      startActivityAndCollapse(PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    } else {
      @Suppress("DEPRECATION") startActivityAndCollapse(i)
    }
  }
}

class BlocoFalar : BlocoDoElysium() {
  override fun endereco(): String = Ilha.chave(this)?.let { "elysium://falar?k=$it" } ?: "elysium://chat"
}

class BlocoPc : BlocoDoElysium() {
  /** Com a mesma chave: um link de fora não liga o PC. Sem ela ainda, só abre a aba PC. */
  override fun endereco(): String = Ilha.chave(this)?.let { "elysium://acordar?k=$it" } ?: "elysium://pc"
}
