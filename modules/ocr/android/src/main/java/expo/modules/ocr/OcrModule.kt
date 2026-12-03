package expo.modules.ocr

import android.graphics.Rect
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * On-device OCR with Google ML Kit. Nothing leaves the phone.
 * `latin` reads English and other Latin-script languages; `devanagari` reads Hindi,
 * Marathi, Nepali… and also Latin text, so it suits mixed Hindi + English images.
 */
class OcrModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Ocr")

    AsyncFunction("recognizeAsync") { uri: String, script: String, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

      val image = try {
        // fromFilePath applies the EXIF orientation, so rotated phone photos read correctly.
        InputImage.fromFilePath(context, Uri.parse(uri))
      } catch (e: Exception) {
        promise.reject("ERR_IMAGE", "Could not open this image.", e)
        null
      } ?: return@AsyncFunction

      val recognizer: TextRecognizer = when (script) {
        "devanagari" -> TextRecognition.getClient(DevanagariTextRecognizerOptions.Builder().build())
        else -> TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      }

      recognizer.process(image)
        .addOnSuccessListener { result ->
          val blocks = result.textBlocks.map { block ->
            mapOf(
              "text" to block.text,
              "lines" to block.lines.map { it.text },
              "frame" to frameOf(block.boundingBox)
            )
          }
          promise.resolve(
            mapOf(
              "text" to result.text,
              "blocks" to blocks,
              "width" to image.width,
              "height" to image.height
            )
          )
          recognizer.close()
        }
        .addOnFailureListener { e ->
          promise.reject("ERR_OCR", e.message ?: "Text recognition failed.", e)
          recognizer.close()
        }
    }
  }

  private fun frameOf(rect: Rect?): Map<String, Int>? =
    rect?.let { mapOf("x" to it.left, "y" to it.top, "width" to it.width(), "height" to it.height()) }
}
