#import <CarPlay/CarPlay.h>

NS_ASSUME_NONNULL_BEGIN

/// CarPlay answers a template the app may not use with an ObjC exception, which Swift cannot catch and would end the app.
@interface CarPlayGuard : NSObject
/// Creates and pushes a search template. Returns nil and sets `reason` when CarPlay refuses it at once; a later refusal
/// comes through `completion`.
+ (nullable CPSearchTemplate *)pushSearchOn:(CPInterfaceController *)controller
                                   delegate:(id<CPSearchTemplateDelegate>)delegate
                                     reason:(NSString *_Nullable *_Nonnull)reason
                                 completion:(void (^)(BOOL pushed, NSError *_Nullable error))completion NS_SWIFT_UI_ACTOR;
/// Puts buttons above a list's rows. Returns CarPlay's reason when it refuses them.
+ (nullable NSString *)setHeaderButtons:(NSArray<CPGridButton *> *)buttons onList:(CPListTemplate *)list NS_SWIFT_UI_ACTOR API_AVAILABLE(ios(26.0));
/// Puts a cover with buttons at the top of a list. Returns CarPlay's reason when it refuses it. Called by name from the
/// nitro-player patch, which makes the header.
+ (nullable NSString *)setDetailsHeader:(CPListTemplateDetailsHeader *)header onList:(CPListTemplate *)list NS_SWIFT_UI_ACTOR API_AVAILABLE(ios(26.4));
/// The bounds of the scene's window, zero when it has none or CarPlay refuses: Apple documents it for navigation apps only.
+ (CGRect)windowBoundsOf:(CPTemplateApplicationScene *)scene NS_SWIFT_NAME(windowBounds(of:)) NS_SWIFT_UI_ACTOR;
@end

NS_ASSUME_NONNULL_END
