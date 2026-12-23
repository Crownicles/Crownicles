Pod::Spec.new do |s|
  s.name = 'SmoothAnimations'
  s.version = '1.0.0'
  s.summary = 'Runs the animations of React Native at the full rate of the screen.'
  s.author = 'Crownicles'
  s.homepage = 'https://crownicles.com'
  s.license = { :type => 'AGPL-3.0' }
  s.platforms = { :ios => '16.4' }
  s.source = { :git => '' }
  s.source_files = '**/*.{h,m}'
  s.frameworks = 'QuartzCore', 'UIKit'
end
