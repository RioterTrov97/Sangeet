Pod::Spec.new do |s|
  s.name           = 'HomeWidgets'
  s.version        = '1.0.0'
  s.summary        = 'Shares the last and recent songs with the Home Screen widgets'
  s.description    = 'Writes a snapshot and small covers to the App Group and reloads the widget timelines.'
  s.author         = ''
  s.homepage       = 'https://github.com/'
  s.license        = 'MIT'
  s.platforms      = { :ios => '17.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.{h,m,swift}'
end
