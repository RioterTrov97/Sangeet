#import "CarPlayGuard.h"

@implementation CarPlayGuard

+ (CPSearchTemplate *)pushSearchOn:(CPInterfaceController *)controller
                          delegate:(id<CPSearchTemplateDelegate>)delegate
                            reason:(NSString **)reason
                        completion:(void (^)(BOOL, NSError *))completion {
  @try {
    CPSearchTemplate *screen = [[CPSearchTemplate alloc] init];
    screen.delegate = delegate;
    [controller pushTemplate:screen animated:YES completion:completion];
    return screen;
  } @catch (NSException *e) {
    *reason = e.reason ?: e.name;
    return nil;
  }
}

+ (NSString *)setHeaderButtons:(NSArray<CPGridButton *> *)buttons onList:(CPListTemplate *)list {
  @try {
    list.headerGridButtons = buttons;
    return nil;
  } @catch (NSException *e) {
    return e.reason ?: e.name;
  }
}

+ (NSString *)setDetailsHeader:(CPListTemplateDetailsHeader *)header onList:(CPListTemplate *)list {
  @try {
    list.listHeader = header;
    return nil;
  } @catch (NSException *e) {
    return e.reason ?: e.name;
  }
}

+ (CGRect)windowBoundsOf:(CPTemplateApplicationScene *)scene {
  @try {
    UIWindow *window = scene.carWindow;
    return window ? window.bounds : CGRectZero;
  } @catch (NSException *e) {
    return CGRectZero;
  }
}

@end
