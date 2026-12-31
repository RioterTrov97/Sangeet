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
@end

NS_ASSUME_NONNULL_END
