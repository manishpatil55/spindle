// Tells the app what this Mac is playing, whichever player it comes from.
//
// macOS keeps a "now playing" record of every player, and shows one of them in the menu bar. That
// one is often a video, so this looks at all of them and tells of the one with a song. Since macOS 15.4 only Apple's own tools may read it, so this is a library that
// reader.pl loads into /usr/bin/perl, which is one of them.
//
// Writes one line of JSON whenever something changes. It only reads: nothing here can
// change what plays. It stops when its input closes.
#import <Foundation/Foundation.h>
#import <ImageIO/ImageIO.h>

@interface NSObject (MediaRemote)
+ (id)localNowPlayingPlayerPath;
- (id)initWithPlayerPath:(id)path;
- (id)initWithOrigin:(id)origin client:(id)client player:(id)player;
- (void)requestNowPlayingInfoOnQueue:(dispatch_queue_t)queue completion:(void (^)(NSDictionary *info, NSError *error))done;
- (void)requestIsPlayingOnQueue:(dispatch_queue_t)queue completion:(void (^)(BOOL playing, NSError *error))done;
- (void)requestNowPlayingItemArtworkWithCompletion:(void (^)(id artwork, NSError *error))done;
- (NSData *)imageData;
- (id)client;
- (id)origin;
- (NSString *)bundleIdentifier;
- (NSString *)parentApplicationBundleIdentifier;
- (NSString *)displayName;
@end

static NSString *const Key = @"kMRMediaRemoteNowPlayingInfo";

/// The cover as a JPEG no larger than 300 pixels, whatever format the player gave.
static NSString *smallCover(NSData *data) {
    if (!data.length) return nil;
    CGImageSourceRef source = CGImageSourceCreateWithData((__bridge CFDataRef)data, NULL);
    if (!source) return nil;
    NSDictionary *size = @{(id)kCGImageSourceCreateThumbnailFromImageAlways : @YES,
                           (id)kCGImageSourceThumbnailMaxPixelSize : @300};
    CGImageRef image = CGImageSourceCreateThumbnailAtIndex(source, 0, (__bridge CFDictionaryRef)size);
    CFRelease(source);
    if (!image) return nil;
    NSMutableData *jpeg = [NSMutableData data];
    CGImageDestinationRef out = CGImageDestinationCreateWithData((__bridge CFMutableDataRef)jpeg, CFSTR("public.jpeg"), 1, NULL);
    CGImageDestinationAddImage(out, image, (__bridge CFDictionaryRef)@{(id)kCGImageDestinationLossyCompressionQuality : @0.85});
    BOOL written = CGImageDestinationFinalize(out);
    CFRelease(out);
    CGImageRelease(image);
    return written ? [jpeg base64EncodedStringWithOptions:0] : nil;
}

static void say(NSDictionary *moment) {
    NSData *line = [NSJSONSerialization dataWithJSONObject:moment options:0 error:nil];
    fwrite(line.bytes, 1, line.length, stdout);
    fputc('\n', stdout);
    fflush(stdout);
}

typedef void (*GetClients)(dispatch_queue_t queue, void (^done)(NSArray *clients));

/// What one player says.
@interface Player : NSObject
@property id path;
@property NSDictionary *info;
@property BOOL playing, first;
@end

@implementation Player
- (id)get:(NSString *)name { return self.info[[Key stringByAppendingString:name]]; }

- (NSString *)app {
    id client = [self.path client];
    return [client parentApplicationBundleIdentifier] ?: [client bundleIdentifier] ?: @"";
}

/// A song names its album and a video does not. The app decides what is music (app/music.js); this only
/// picks who to tell it about: a song that plays, Spotify's if several do, then one that is paused, then anything else.
- (int)rank {
    if (![[self get:@"Title"] length]) return 0;
    BOOL spotify = [self.app isEqual:@"com.spotify.client"], song = [[self get:@"Album"] length] || spotify || [self.app isEqual:@"com.apple.Music"];
    return 1 + song * 8 + self.playing * (4 + spotify * 2) + self.first;
}
@end

@interface Reader : NSObject
@property GetClients clients;
@end

@implementation Reader {
    Class _request;
    NSString *_said, *_coverOf, *_cover;
    int _coverTries, _look;
    NSDate *_asked;
}

- (instancetype)init {
    _request = NSClassFromString(@"MRNowPlayingRequest");
    return self;
}

- (void)look {
    if (_asked && -_asked.timeIntervalSinceNow < 1) return [self soon]; // still waiting for the answers
    _asked = NSDate.date;
    int look = ++_look;
    id first = [_request localNowPlayingPlayerPath];
    void (^ask)(NSArray *) = ^(NSArray *paths) {
        NSMutableArray<Player *> *players = [NSMutableArray new];
        dispatch_group_t answers = dispatch_group_create();
        for (id path in paths) {
            Player *player = [Player new];
            player.path = path;
            player.first = [[[path client] bundleIdentifier] isEqual:[[first client] bundleIdentifier]];
            [players addObject:player];
            id request = [[self->_request alloc] initWithPlayerPath:path];
            dispatch_group_enter(answers);
            [request requestNowPlayingInfoOnQueue:dispatch_get_main_queue() completion:^(NSDictionary *info, NSError *error) {
                player.info = info;
                dispatch_group_leave(answers);
            }];
            dispatch_group_enter(answers);
            [request requestIsPlayingOnQueue:dispatch_get_main_queue() completion:^(BOOL playing, NSError *error) {
                player.playing = playing && [[player get:@"PlaybackRate"] doubleValue] > 0;
                dispatch_group_leave(answers);
            }];
        }
        dispatch_group_notify(answers, dispatch_get_main_queue(), ^{
            if (look != self->_look) return; // too late: asked again since
            self->_asked = nil;
            Player *best = nil;
            for (Player *player in players) if (player.rank > best.rank) best = player;
            [self tell:best];
        });
    };
    if (!self.clients) return ask(first ? @[ first ] : @[]);
    self.clients(dispatch_get_main_queue(), ^(NSArray *clients) {
        NSMutableArray *paths = [NSMutableArray new];
        for (id client in clients) [paths addObject:[[NSClassFromString(@"MRPlayerPath") alloc] initWithOrigin:[first origin] client:client player:nil]];
        ask(paths);
    });
}

- (void)soon {
    [NSObject cancelPreviousPerformRequestsWithTarget:self selector:@selector(look) object:nil];
    [self performSelector:@selector(look) withObject:nil afterDelay:0.2];
}

- (void)tell:(Player *)player {
    id (^get)(NSString *) = ^(NSString *name) { return [player get:name]; };
    NSString *title = get(@"Title");
    if (!title.length) {
        if (![_said isEqual:@"nothing"]) say(@{@"state" : @"off"});
        _said = @"nothing";
        return;
    }
    id path = player.path;
    NSString *app = player.app;
    double rate = [get(@"PlaybackRate") doubleValue];
    BOOL playing = player.playing;
    double elapsed = [get(@"ElapsedTime") doubleValue];
    NSDate *since = get(@"Timestamp");
    // The record says where the song was at some past instant; bring that up to now.
    if (playing && [since isKindOfClass:NSDate.class]) elapsed += -since.timeIntervalSinceNow * rate;
    double started = playing ? NSDate.date.timeIntervalSince1970 - elapsed : elapsed;

    NSString *song = [NSString stringWithFormat:@"%@|%@|%@|%@", app, title, get(@"Artist") ?: @"", get(@"Album") ?: @""];
    if (![song isEqual:_coverOf]) { _coverOf = song; _cover = nil; _coverTries = 0; }
    if (!_cover && _coverTries < 8) {
        _coverTries++;
        [[[_request alloc] initWithPlayerPath:path] requestNowPlayingItemArtworkWithCompletion:^(id artwork, NSError *error) {
            NSString *cover = smallCover([artwork imageData]);
            dispatch_async(dispatch_get_main_queue(), ^{
                if (!cover || ![song isEqual:self->_coverOf] || self->_cover) return;
                self->_cover = cover;
                [self look];
            });
        }];
    }

    // Two seconds of slack, so that rounding does not look like a jump in the song.
    NSString *now = [NSString stringWithFormat:@"%@|%d|%.0f|%d|%@", song, playing, started / 2, _cover != nil, get(@"Duration")];
    if ([now isEqual:_said]) return;
    _said = now;
    NSMutableDictionary *moment = [@{
        @"state" : playing ? @"playing" : @"paused", @"title" : title, @"artist" : get(@"Artist") ?: @"",
        @"album" : get(@"Album") ?: @"", @"app" : app, @"player" : [[path client] displayName] ?: @"",
        @"progress_ms" : @((long long)(MAX(elapsed, 0) * 1000)),
        @"duration_ms" : @((long long)([get(@"Duration") doubleValue] * 1000)),
    } mutableCopy];
    if (_cover) moment[@"cover"] = _cover;
    say(moment);
}
@end

__attribute__((visibility("default"))) void run_reader(void) {
    @autoreleasepool {
        NSBundle *framework = [NSBundle bundleWithPath:@"/System/Library/PrivateFrameworks/MediaRemote.framework"];
        if (![framework load] || ![NSClassFromString(@"MRNowPlayingRequest") instancesRespondToSelector:@selector(requestNowPlayingInfoOnQueue:completion:)]) {
            say(@{@"state" : @"off", @"error" : @"This version of macOS does not share what is playing."});
            return;
        }
        CFBundleRef bundle = CFBundleCreate(NULL, (__bridge CFURLRef)framework.bundleURL);
        void (*listen)(dispatch_queue_t) = CFBundleGetFunctionPointerForName(bundle, CFSTR("MRMediaRemoteRegisterForNowPlayingNotifications"));

        Reader *reader = [Reader new];
        reader.clients = CFBundleGetFunctionPointerForName(bundle, CFSTR("MRMediaRemoteGetNowPlayingClients"));
        if (listen) listen(dispatch_get_main_queue());
        for (NSString *name in @[ @"InfoDidChange", @"ApplicationIsPlayingDidChange", @"ApplicationDidChange" ]) {
            [NSNotificationCenter.defaultCenter addObserverForName:[@"kMRMediaRemoteNowPlaying" stringByAppendingString:[name stringByAppendingString:@"Notification"]]
                                                            object:nil queue:NSOperationQueue.mainQueue
                                                        usingBlock:^(NSNotification *note) { [reader look]; }];
        }
        [NSTimer scheduledTimerWithTimeInterval:2 repeats:YES block:^(NSTimer *timer) { @autoreleasepool { [reader look]; } }];
        [reader look];

        NSFileHandle *input = NSFileHandle.fileHandleWithStandardInput;
        input.readabilityHandler = ^(NSFileHandle *handle) {
            if (!handle.availableData.length) exit(0); // the app is gone
        };
        [NSRunLoop.currentRunLoop run];
    }
}
