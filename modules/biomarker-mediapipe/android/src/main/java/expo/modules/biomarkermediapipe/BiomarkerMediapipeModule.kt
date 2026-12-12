package expo.modules.biomarkermediapipe

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import androidx.exifinterface.media.ExifInterface
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.facelandmarker.FaceLandmarker
import com.google.mediapipe.tasks.vision.handlandmarker.HandLandmarker
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.abs
import kotlin.math.max

class BiomarkerMediapipeModule : Module() {
  @Volatile
  private var handLandmarker: HandLandmarker? = null

  @Volatile
  private var faceLandmarker: FaceLandmarker? = null

  private val lock = Any()

  private fun getOrCreateDetectors(): Pair<HandLandmarker, FaceLandmarker> {
    val existingHand = handLandmarker
    val existingFace = faceLandmarker
    if (existingHand != null && existingFace != null) {
      return Pair(existingHand, existingFace)
    }
    synchronized(lock) {
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context is not available")

      if (handLandmarker == null) {
        val handOptions = HandLandmarker.HandLandmarkerOptions.builder()
          .setBaseOptions(
            BaseOptions.builder()
              .setModelAssetPath("hand_landmarker.task")
              .build()
          )
          .setRunningMode(RunningMode.IMAGE)
          .setNumHands(2)
          .setMinHandDetectionConfidence(0.45f)
          .setMinHandPresenceConfidence(0.45f)
          .build()
        handLandmarker = HandLandmarker.createFromOptions(context, handOptions)
      }

      if (faceLandmarker == null) {
        val faceOptions = FaceLandmarker.FaceLandmarkerOptions.builder()
          .setBaseOptions(
            BaseOptions.builder()
              .setModelAssetPath("face_landmarker.task")
              .build()
          )
          .setRunningMode(RunningMode.IMAGE)
          .setNumFaces(1)
          .setOutputFaceBlendshapes(true)
          .setMinFaceDetectionConfidence(0.45f)
          .setMinFacePresenceConfidence(0.45f)
          .build()
        faceLandmarker = FaceLandmarker.createFromOptions(context, faceOptions)
      }

      return Pair(handLandmarker!!, faceLandmarker!!)
    }
  }

  private fun loadUprightBitmap(rawPath: String): Bitmap {
    val cleanPath = rawPath.removePrefix("file://")
    val opts = BitmapFactory.Options().apply {
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val decoded = BitmapFactory.decodeFile(cleanPath, opts)
      ?: throw IllegalArgumentException("Could not decode image at $cleanPath")

    val exif = ExifInterface(cleanPath)
    val orientation = exif.getAttributeInt(
      ExifInterface.TAG_ORIENTATION,
      ExifInterface.ORIENTATION_NORMAL
    )

    val degrees = when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> 90f
      ExifInterface.ORIENTATION_ROTATE_180 -> 180f
      ExifInterface.ORIENTATION_ROTATE_270 -> 270f
      else -> 0f
    }

    if (degrees == 0f) return decoded

    val matrix = Matrix().apply { postRotate(degrees) }
    val rotated = Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
    if (rotated != decoded) decoded.recycle()
    return rotated
  }

  private fun computeQualityMetrics(bitmap: Bitmap): Triple<Double, Double, Double> {
    val w = bitmap.width
    val h = bitmap.height
    if (w <= 8 || h <= 8) return Triple(0.0, 0.0, 0.0)

    val pixels = IntArray(w * h)
    bitmap.getPixels(pixels, 0, w, 0, 0, w, h)

    val startX = (w * 0.2).toInt()
    val endX = (w * 0.8).toInt()
    val startY = (h * 0.2).toInt()
    val endY = (h * 0.8).toInt()
    val step = 4

    fun lumaAt(px: Int, py: Int): Double {
      val c = pixels[py * w + px]
      val r = (c shr 16) and 0xFF
      val g = (c shr 8) and 0xFF
      val b = c and 0xFF
      return 0.299 * r + 0.587 * g + 0.114 * b
    }

    var sumLuma = 0.0
    var glareCount = 0
    var sampleCount = 0
    var lapSum = 0.0
    var lapSqSum = 0.0
    var lapCount = 0

    var y = startY
    while (y < endY - step) {
      var x = startX
      while (x < endX - step) {
        val c = lumaAt(x, y)
        sumLuma += c
        if (c >= 245.0) glareCount += 1
        sampleCount += 1

        if (x >= startX + step && y >= startY + step) {
          val lap =
            4.0 * c -
              lumaAt(x, y - step) -
              lumaAt(x, y + step) -
              lumaAt(x - step, y) -
              lumaAt(x + step, y)
          lapSum += lap
          lapSqSum += lap * lap
          lapCount += 1
        }
        x += step
      }
      y += step
    }

    if (sampleCount == 0 || lapCount == 0) return Triple(0.0, 0.0, 0.0)
    val brightnessMean = sumLuma / sampleCount
    val glareRatio = glareCount.toDouble() / sampleCount.toDouble()
    val lapMean = lapSum / lapCount
    val sharpnessScore = max(0.0, lapSqSum / lapCount - lapMean * lapMean)
    return Triple(brightnessMean, sharpnessScore, glareRatio)
  }

  override fun definition() = ModuleDefinition {
    Name("BiomarkerMediapipe")

    AsyncFunction("analyzeCapture") { imagePath: String ->
      val (handDetector, faceDetector) = getOrCreateDetectors()
      val bitmap = loadUprightBitmap(imagePath)

      try {
        val (brightnessMean, sharpnessScore, glareRatio) = computeQualityMetrics(bitmap)
        val mpImage = BitmapImageBuilder(bitmap).build()

        // 1. HandLandmarker (up to 2 hands)
        val handResult = handDetector.detect(mpImage)
        val handLandmarksList = handResult.landmarks()
        val handednessList = handResult.handednesses()
        val fingertipIndices = listOf(4, 8, 12, 16, 20)

        val hands = handLandmarksList.mapIndexed { idx, landmarks ->
          val label = handednessList.getOrNull(idx)?.firstOrNull()?.categoryName() ?: "Unknown"
          val fingertips = fingertipIndices.mapNotNull { lmIdx ->
            landmarks.getOrNull(lmIdx)?.let { lm ->
              mapOf(
                "index" to lmIdx,
                "x" to lm.x().toDouble(),
                "y" to lm.y().toDouble(),
                "z" to lm.z().toDouble()
              )
            }
          }
          mapOf(
            "handedness" to label,
            "fingertips" to fingertips
          )
        }

        // 2. FaceLandmarker (jawOpen + inner lip separation)
        val faceResult = faceDetector.detect(mpImage)
        val faceLandmarks = faceResult.faceLandmarks().firstOrNull()
        val faceDetected = faceLandmarks != null && faceLandmarks.size > 14

        var jawOpenScore = 0.0
        var lipSeparationNorm = 0.0
        var mouthCentered = false

        if (faceDetected && faceLandmarks != null) {
          val upperLip = faceLandmarks[13]
          val lowerLip = faceLandmarks[14]
          lipSeparationNorm = abs(lowerLip.y().toDouble() - upperLip.y().toDouble())
          val mouthX = (upperLip.x() + lowerLip.x()) / 2.0f
          val mouthY = (upperLip.y() + lowerLip.y()) / 2.0f
          mouthCentered = mouthX in 0.2f..0.8f && mouthY in 0.2f..0.88f

          val blendshapes = faceResult.faceBlendshapes().orElse(emptyList()).firstOrNull()
          val jawCategory = blendshapes?.firstOrNull { it.categoryName() == "jawOpen" }
          if (jawCategory != null) {
            jawOpenScore = jawCategory.score().toDouble()
          }
        }

        mapOf(
          "handsCount" to hands.size,
          "hands" to hands,
          "faceDetected" to faceDetected,
          "jawOpenScore" to jawOpenScore,
          "lipSeparationNorm" to lipSeparationNorm,
          "mouthCentered" to mouthCentered,
          "brightnessMean" to brightnessMean,
          "sharpnessScore" to sharpnessScore,
          "glareRatio" to glareRatio
        )
      } finally {
        bitmap.recycle()
      }
    }

    OnDestroy {
      handLandmarker?.close()
      handLandmarker = null
      faceLandmarker?.close()
      faceLandmarker = null
    }
  }
}
