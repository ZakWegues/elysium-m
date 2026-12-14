package expo.modules.bolha

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.util.Base64
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.min

/**
 * 13/12: o arquivo escolhido na bolha virando algo que a Ely lê. Imagem e PDF vão para a visão do
 * PC (`vision.ask`, até 8 MB): a imagem reduzida a 1600 px em JPEG; o PDF com as 2 primeiras
 * páginas desenhadas uma embaixo da outra (o Android não tira texto de PDF). Texto vai como texto
 * (até 30 mil caracteres). Tudo fora da linha principal.
 */
internal object Anexos {
  private const val LADO = 1600

  private fun jpeg(b: Bitmap): String {
    val out = ByteArrayOutputStream()
    b.compress(Bitmap.CompressFormat.JPEG, 85, out)
    return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
  }

  fun imagem(c: Context, uri: Uri): String? {
    val limites = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    c.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, limites) }
    if (limites.outWidth <= 0) return null
    var amostra = 1
    while (max(limites.outWidth, limites.outHeight) / (amostra * 2) >= LADO) amostra *= 2
    val b = c.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = amostra }) } ?: return null
    val escala = min(1f, LADO.toFloat() / max(b.width, b.height))
    val final = if (escala < 1f) Bitmap.createScaledBitmap(b, (b.width * escala).toInt(), (b.height * escala).toInt(), true) else b
    return jpeg(final)
  }

  /** As 2 primeiras páginas numa imagem só, e quantas páginas o PDF tem. */
  fun pdf(c: Context, uri: Uri): Pair<String, Int>? {
    val fd = c.contentResolver.openFileDescriptor(uri, "r") ?: return null
    fd.use {
      PdfRenderer(it).use { r ->
        if (r.pageCount == 0) return null
        val quantas = min(2, r.pageCount)
        val largura = 1100
        val paginas = (0 until quantas).map { i ->
          r.openPage(i).use { p ->
            val alt = (largura.toFloat() * p.height / p.width).toInt()
            Bitmap.createBitmap(largura, alt, Bitmap.Config.ARGB_8888).also { bmp ->
              bmp.eraseColor(Color.WHITE)
              p.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            }
          }
        }
        val junta = Bitmap.createBitmap(largura, paginas.sumOf { it.height }, Bitmap.Config.ARGB_8888)
        var y = 0f
        Canvas(junta).apply { paginas.forEach { drawBitmap(it, 0f, y, null); y += it.height } }
        return jpeg(junta) to r.pageCount
      }
    }
  }

  fun texto(c: Context, uri: Uri): String? =
    c.contentResolver.openInputStream(uri)?.use { it.bufferedReader().readText() }?.take(30_000)?.takeIf { it.isNotBlank() }
}
