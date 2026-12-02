import { Alert, Platform } from 'react-native';
import { COMMERCE_PREVIEW_MESSAGE } from '@va-dunu/core';

export function showCommercePreviewNotice() {
  if (Platform.OS === 'web') {
    globalThis.alert(COMMERCE_PREVIEW_MESSAGE);
  } else {
    Alert.alert('Preview mode', COMMERCE_PREVIEW_MESSAGE);
  }
}
