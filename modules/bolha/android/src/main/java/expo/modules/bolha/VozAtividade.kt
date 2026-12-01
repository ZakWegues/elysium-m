package expo.modules.bolha

import android.app.Activity
import android.os.Bundle
import android.view.WindowManager

/**
 * 01/12 (o dono: "eu clico e não me ouve, não aparece minha transcrição"): serviço em segundo plano
 * não tem microfone no Android 11+ — o reconhecimento de voz só ouve quando o app está "em cima".
 * Esta tela transparente e sem toque fica aberta só enquanto a Ely ouve: o app vira o de cima, o
 * microfone libera, e o painel da bolha continua por cima de tudo. Some sozinha no fim.
 */
class VozAtividade : Activity() {
  companion object { @Volatile var atual: VozAtividade? = null }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    atual = this
    // Toque passa para o app de baixo (e o "toque fora" do painel continua fechando).
    window.addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL)
    overridePendingTransition(0, 0)
  }

  override fun onResume() {
    super.onResume()
    val s = BolhaServico.atual
    if (s == null) finish() else s.microfoneLiberado()
  }

  override fun finish() {
    super.finish()
    overridePendingTransition(0, 0)
  }

  override fun onDestroy() {
    if (atual === this) atual = null
    super.onDestroy()
  }
}
