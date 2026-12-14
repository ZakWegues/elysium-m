package expo.modules.bolha

import android.Manifest
import android.app.Activity
import android.content.ClipboardManager
import android.content.ContentUris
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore

/**
 * 13/12 (o dono: "quero poder enviar arquivos também quando eu tiver com essa partezinha ativa"):
 * o serviço da bolha não abre seletor, não pede permissão e não lê a área de transferência (o
 * Android só deixa o app "em cima" ler). Esta tela transparente faz uma das três coisas e devolve
 * para a bolha, que manda a Ely ler:
 *  - "arquivo": o seletor de documentos (imagem, PDF, texto);
 *  - "ultima": a foto/print mais recente da galeria (pede a permissão de fotos na 1ª vez);
 *  - "colar": o texto copiado.
 */
class AnexoAtividade : Activity() {
  companion object {
    const val MODO = "modo"
    private const val ESCOLHER = 41
    private const val PERMISSAO = 42
  }

  private var modo = "arquivo"

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    overridePendingTransition(0, 0)
    modo = intent.getStringExtra(MODO) ?: "arquivo"
    when (modo) {
      "arquivo" -> abrirSeletor()
      "ultima" -> if (temPermissaoDeFotos()) ultimaFoto() else requestPermissions(permissoesDeFotos(), PERMISSAO)
      // "colar": a área de transferência só abre com a janela em foco (onWindowFocusChanged).
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (!hasFocus || modo != "colar") return
    modo = "" // uma vez só
    val cm = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
    val texto = runCatching { cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString() }.getOrNull()
    devolver { it.colado(texto?.trim().orEmpty()) }
  }

  private fun abrirSeletor() {
    val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
      .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/*", "application/pdf", "text/*", "application/json"))
    runCatching { startActivityForResult(i, ESCOLHER) }.onFailure { devolver { it.anexoFalhou("Não achei o seletor de arquivos.") } }
  }

  @Deprecated("API antiga de propósito: a tela vive só o tempo do seletor")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode != ESCOLHER) return
    val uri = data?.data
    devolver { if (resultCode == RESULT_OK && uri != null) it.arquivoEscolhido(uri) else it.anexoCancelado() }
  }

  private fun permissoesDeFotos(): Array<String> = when {
    Build.VERSION.SDK_INT >= 34 -> arrayOf(Manifest.permission.READ_MEDIA_IMAGES, "android.permission.READ_MEDIA_VISUAL_USER_SELECTED")
    Build.VERSION.SDK_INT >= 33 -> arrayOf(Manifest.permission.READ_MEDIA_IMAGES)
    else -> arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
  }

  private fun temPermissaoDeFotos() = permissoesDeFotos().any { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    if (requestCode != PERMISSAO) return
    if (temPermissaoDeFotos()) ultimaFoto() else devolver { it.anexoFalhou("Sem a permissão de fotos não consigo pegar o último print.") }
  }

  private fun ultimaFoto() {
    val colecao = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
    val uri: Uri? = runCatching {
      contentResolver.query(colecao, arrayOf(MediaStore.Images.Media._ID), null, null, "${MediaStore.Images.Media.DATE_ADDED} DESC")?.use { c ->
        if (c.moveToFirst()) ContentUris.withAppendedId(colecao, c.getLong(0)) else null
      }
    }.getOrNull()
    devolver { if (uri != null) it.arquivoEscolhido(uri) else it.anexoFalhou("Não achei nenhuma foto na galeria.") }
  }

  private fun devolver(f: (BolhaServico) -> Unit) {
    BolhaServico.atual?.let(f)
    finish()
  }

  override fun finish() {
    super.finish()
    overridePendingTransition(0, 0)
  }
}
