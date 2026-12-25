# Adds the AdsSmoke UI test to the generated Xcode project (simulator only, never in a release build).
require 'xcodeproj'
path, bundle = ARGV
project = Xcodeproj::Project.open(path)
app = project.targets.find { |t| t.name == 'App' } or raise 'App target missing'
t = project.new_target(:ui_test_bundle, 'AdsSmoke', :ios, '15.0')
t.add_dependency(app)
t.source_build_phase.add_file_reference(project.main_group.new_file(File.expand_path('AdsSmoke.swift', __dir__)))
t.build_configurations.each do |c|
  c.build_settings.merge!('PRODUCT_NAME' => 'AdsSmoke', 'PRODUCT_BUNDLE_IDENTIFIER' => bundle + '.adssmoke',
    'TEST_TARGET_NAME' => 'App', 'SWIFT_VERSION' => '5.0', 'GENERATE_INFOPLIST_FILE' => 'YES', 'CODE_SIGNING_ALLOWED' => 'NO')
end
project.save
s = Xcodeproj::XCScheme.new
s.add_build_target(app)
s.add_build_target(t)
s.add_test_target(t)
s.set_launch_target(app)
s.save_as(project.path, 'AdsSmoke', true)
