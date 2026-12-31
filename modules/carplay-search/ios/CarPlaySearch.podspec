Pod::Spec.new do |s|
  s.name           = 'CarPlaySearch'
  s.version        = '1.0.0'
  s.summary        = 'CarPlay keyboard search (CPSearchTemplate, iOS 27+)'
  s.description    = 'Pushes a CPSearchTemplate on the connected CarPlay scene and gets its rows from JS.'
  s.author         = ''
  s.homepage       = 'https://github.com/'
  s.license        = 'MIT'
  s.platforms      = { :ios => '17.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'CarPlay'
  s.source_files   = '**/*.{h,m,swift}'
end
