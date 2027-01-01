package com.crownicles.otheraudio

import android.content.Context
import android.media.AudioManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OtherAudioModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OtherAudio")

    // Android cannot tell apps apart: this is only asked while the app itself is silent.
    Function("isPlaying") {
      val audio = appContext.reactContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      audio?.isMusicActive ?: false
    }
  }
}
