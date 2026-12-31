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

@end
