Pod::Spec.new do |s|
  s.name = 'OtherAudio'
  s.version = '1.0.0'
  s.summary = 'Tells whether another app is already playing something.'
  s.author = 'Crownicles'
  s.homepage = 'https://crownicles.com'
  s.license = { :type => 'AGPL-3.0' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
  s.frameworks = 'AVFAudio'
end
