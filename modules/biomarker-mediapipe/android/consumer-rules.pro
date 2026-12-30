# Preserve Google MediaPipe Tasks Vision, Protobuf, and Flogger stack inspection in R8/ProGuard release builds
-keep class com.google.mediapipe.** { *; }
-keep class com.google.protobuf.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { *; }
-keep class com.google.common.flogger.** { *; }
-keepattributes SourceFile,LineNumberTable
-dontwarn com.google.mediapipe.**
-dontwarn com.google.common.flogger.**
