#import <QuartzCore/QuartzCore.h>
#import <UIKit/UIKit.h>
#import <objc/runtime.h>

/*
 * React Native drives its native animations with a CADisplayLink that asks for no frame rate, and iOS then
 * runs it at 60 Hz even on a 120 Hz screen: sheets, tabs and fights move visibly less smoothly than a scroll.
 * The display link of that one class asks for the full rate; every other one is left as it is.
 * To remove once React Native sets `preferredFrameRateRange` itself (RCTNativeAnimatedNodesManager).
 */
static NSString *const kAnimatedManagerClass = @"RCTNativeAnimatedNodesManager";
static const float kMinimumFramesPerSecond = 80;

@interface SmoothAnimations : NSObject
@end

@implementation SmoothAnimations

+ (void)load
{
  SEL selector = @selector(displayLinkWithTarget:selector:);
  Method method = class_getClassMethod([CADisplayLink class], selector);
  if (method == NULL) {
    return;
  }
  CADisplayLink * (*original)(id, SEL, id, SEL) = (CADisplayLink * (*)(id, SEL, id, SEL)) method_getImplementation(method);
  method_setImplementation(method, imp_implementationWithBlock(^CADisplayLink *(id linkClass, id target, SEL action) {
    CADisplayLink *link = original(linkClass, selector, target, action);
    Class animatedManager = NSClassFromString(kAnimatedManagerClass);
    if (animatedManager != Nil && [target isKindOfClass:animatedManager]) {
      float maximum = (float)UIScreen.mainScreen.maximumFramesPerSecond;
      link.preferredFrameRateRange = CAFrameRateRangeMake(MIN(kMinimumFramesPerSecond, maximum), maximum, maximum);
    }
    return link;
  }));
}

@end
