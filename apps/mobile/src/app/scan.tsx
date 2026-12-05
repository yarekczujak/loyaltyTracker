import React, {useEffect, useRef, useState} from 'react';
import {Image, Pressable, StyleSheet, Text, View, useWindowDimensions} from 'react-native';
import {BlurTargetView, BlurView} from 'expo-blur';
import {CameraView, useCameraPermissions, type BarcodeScanningResult} from 'expo-camera';
import * as Haptics from 'expo-haptics';
import {router} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {X} from 'lucide-react-native';
import Svg, {Path} from 'react-native-svg';

import {BrandButton} from '../components/BrandButton';
import {BrandDialog} from '../components/BrandDialog';
import {MaskedView} from '../components/MaskedView';
import {SafeScreen} from '../components/SafeScreen';
import {useFit} from '../hooks/useFit';
import {useLoyalty} from '../context/LoyaltyContext';
import {colors, fonts} from '../theme';
import {brandImage} from '../utils/brandImage';
import {SCAN_FRAME_RADIUS, holePath, scanLayout} from '../utils/layout';

/** the troll from the app icon, without the icon's margin: no background, the camera shows around it */
const logo = require('../../assets/brand/troll.png');

/** how long the green frame shows before the scanner closes */
const DONE_MS = 1400;

/**
 * The customer scans the till's QR code: a stamp, or - on a full card - the offer of the reward.
 * The camera is blurred and darkened everywhere but in the frame; the troll under the frame shows it is the app.
 */
export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();
  // on a lower phone: the design's frame and close button, scaled down
  const fit = useFit();
  const layout = scanLayout({width, height, bars: insets.top + insets.bottom, fit});
  const [permission, requestPermission] = useCameraPermissions();
  const {checkScan, addStamp, redeem, program, promoTitle, brandImages, state} = useLoyalty();
  // the camera reports the same code many times a second - one scan at a time
  const busy = useRef(false);
  /** the camera, blurred everywhere but in the scanner frame */
  const blurTarget = useRef<React.ComponentRef<typeof View>>(null);
  /** the stamp is taken: the frame turns green, the scanner closes a moment later */
  const [done, setDone] = useState(false);
  /** the card is full: the reward is offered */
  const [offer, setOffer] = useState(false);
  /** a QR code that is not the till's was scanned */
  const [wrongCode, setWrongCode] = useState(false);
  /** the business blocked the customer: no stamps */
  const [blocked, setBlocked] = useState(false);
  /** the scanner closing itself after a stamp */
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** the till's code, for the reward taken after the dialog */
  const tillCode = useRef('');

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const onScanned = async ({data}: BarcodeScanningResult) => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    const check = await checkScan(data);

    switch (check.kind) {
      case 'not-till-code':
      case 'other-business':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setWrongCode(true);
        return;

      case 'stamp':
        await addStamp(data);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setDone(true);
        closing.current = setTimeout(leave, DONE_MS);
        return;

      case 'blocked':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setBlocked(true);
        return;

      case 'offer-redeem':
        tillCode.current = data;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setOffer(true);
        return;
    }
  };

  // the server refused the stamp just taken (blocked in the panel a moment ago): the dialog, not the green frame -
  // and the scanner waits for the customer to read it
  const refused = done && state.customer.blocked === true;
  useEffect(() => {
    if (refused && closing.current) {
      clearTimeout(closing.current);
      closing.current = null;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  }, [refused]);

  const frameLeft = (width - layout.frame) / 2;
  const frameTop = insets.top + layout.top;

  return (
    <View style={styles.screen}>
      {permission?.granted ? (
        <>
          <BlurTargetView ref={blurTarget} testID="blur-target" style={StyleSheet.absoluteFill}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{barcodeTypes: ['qr']}}
              onBarcodeScanned={done ? undefined : onScanned}
            />
          </BlurTargetView>

          {/* one blur over the whole camera, masked: a hole shaped like the frame (rounded the same) stays clear */}
          <MaskedView
            testID="blur-masked"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
            maskElement={
              <Svg width="100%" height="100%">
                <Path
                  testID="blur-mask"
                  d={holePath(frameLeft, frameTop, layout.frame, SCAN_FRAME_RADIUS)}
                  fill="black"
                  fillRule="evenodd"
                />
              </Svg>
            }>
            <BlurView
              testID="blur"
              blurTarget={blurTarget}
              blurMethod="dimezisBlurViewSdk31Plus"
              // a Gaussian blur on Android 12+ (RenderEffect); its radius is intensity / blurReductionFactor: 50
              intensity={100}
              blurReductionFactor={2}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
            {/* and darkened: outside the frame is hardly visible */}
            <View testID="blur-dim" style={styles.dim} />
          </MaskedView>

          <SafeScreen style={styles.overlay} pointerEvents="none">
            {/* the frame on top, as big as fits */}
            <View
              testID="scan-frame"
              style={[
                styles.frame,
                {width: layout.frame, height: layout.frame, marginTop: layout.top},
                done && !refused && styles.frameDone,
              ]}
            />
            <View style={{height: layout.gap}} />
            {/* the logo under the frame, down to the bottom: a screenshot shows it is the app, not a plain photo */}
            <Image
              source={brandImage(brandImages.scan, logo)}
              style={{width: layout.logoWidth, height: layout.logoHeight}}
              resizeMode="contain"
              accessibilityLabel="Troll Kebab"
            />
          </SafeScreen>
        </>
      ) : (
        <SafeScreen style={styles.permission}>
          {permission && (
            <>
              <Text style={styles.permissionText}>Żeby zebrać pieczątkę, zeskanuj aparatem kod przy kasie.</Text>
              <BrandButton title="Włącz aparat" onPress={requestPermission} />
            </>
          )}
        </SafeScreen>
      )}

      <Pressable
        style={[styles.close, {top: insets.top + 12 * fit.k, left: 16 * fit.k, transform: [{scale: fit.k}]}]}
        onPress={leave}
        accessibilityLabel="Zamknij"
        hitSlop={12}>
        <X color={colors.text} size={28} />
      </Pressable>

      {wrongCode && (
        <BrandDialog
          title="To nie ten kod"
          tone="warning"
          message="Zeskanuj kod Troll Kebab, który pokażemy Ci przy kasie."
          onClose={() => {
            setWrongCode(false);
            busy.current = false;
          }}
        />
      )}

      {(blocked || refused) && (
        <BrandDialog
          title="Karta zablokowana"
          tone="warning"
          message="Zapytaj obsługę lokalu, co się stało."
          onClose={leave}
        />
      )}

      {offer && (
        <BrandDialog
          title="Masz pełną kartę!"
          message={`Wykorzystaj pieczątki i odbierz \n\n ${promoTitle} \n\n  Pokaż następny ekran przy kasie.`}
          action={{
            title: 'Wykorzystaj',
            onPress: async () => {
              await redeem(tillCode.current);
              router.replace('/reward');
            },
          }}
          onClose={leave}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000',
  },
  permission: {
    flex: 1,
    justifyContent: 'center',
    gap: 20,
    padding: 32,
    backgroundColor: colors.background,
  },
  permissionText: {
    fontFamily: fonts.hand,
    fontSize: 20,
    color: colors.text,
    textAlign: 'center',
  },
  dim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(30,21,16,0.6)',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
  },
  frame: {
    borderWidth: 4,
    borderRadius: SCAN_FRAME_RADIUS,
    borderColor: colors.accent,
  },
  frameDone: {
    borderColor: colors.reward,
  },
  close: {
    position: 'absolute',
    transformOrigin: 'top left',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(30,21,16,0.7)',
  },
});
