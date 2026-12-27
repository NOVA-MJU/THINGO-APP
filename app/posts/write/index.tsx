import { createBoard, getBoardDetail, updateBoard, type CommunityCategory } from '@/api/posts';
import { Footer } from '@/components/footer';
import { ArrowDownIcon, ArrowLeftIcon, InfoOutlineIcon } from '@/components/icons';
import { PostEditor, type PostEditorHandle, type PostEditorValue } from '@/components/post-editor';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { Option } from '@/components/ui/select';
import * as DropdownMenu from 'zeego/dropdown-menu';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useImageUpload } from '@/hooks/useImageUpload';
import { showAlert } from '@/lib/alert';
import {
  buildContentPreview,
  escapeHtml,
  normalizePostContent,
  serializePostContentForStorage,
} from '@/lib/post-content';
import { cn } from '@/lib/utils';
import { useKeyboard } from '@10play/tentap-editor';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type BoardOption = NonNullable<Option>;
type BoardOptionValue = 'info' | 'free';

type WriteFormProps = {
  isEditMode: boolean;
  title: string;
  contentHtml: string;
  category: Option;
  imageUrl: string | null;
  canSubmit: boolean;
  isSubmitting: boolean;
  editorRef: React.RefObject<PostEditorHandle | null>;
  onTitleChange: (value: string) => void;
  onContentChange: (value: PostEditorValue) => void;
  onCategoryChange: (value: Option) => void;
  onImageUrlChange: (value: string | null) => void;
  onSubmit: () => void;
  bottomInset: number;
  isIOSWeb: boolean;
};

type SubmitContent = {
  preview: string;
  source: string;
  storage: string;
  text: string;
};

type LoggedOutViewProps = {
  bottomInset: number;
  onLoginPress: () => void;
};

type InitialFormState = {
  title: string;
  contentText: string;
  imageUrl: string | null;
  categoryValue: string;
};

// label은 서버로 보내지 않는다. 화면에는 BOARD_OPTION_LABEL_KEYS로 지금 언어의 이름을 보여준다
const DEFAULT_BOARD_OPTION: BoardOption = { value: 'info', label: 'info' };
const BOARD_OPTIONS: BoardOption[] = [DEFAULT_BOARD_OPTION, { value: 'free', label: 'free' }];
const BOARD_OPTION_LABEL_KEYS = {
  info: 'write.boardOptions.info',
  free: 'write.boardOptions.free',
} as const satisfies Record<BoardOptionValue, string>;

// 수정 권한이 없거나 불러오기에 실패했을 때 보여줄 오류. 그릴 때 번역한다
type PrefillErrorKey = 'write.noEditPermission' | 'detail.loadError';

const DEFAULT_FORM_STATE: InitialFormState = {
  title: '',
  contentText: '',
  imageUrl: null,
  categoryValue: DEFAULT_BOARD_OPTION.value,
};

const IOS_WEB_FORM_TOP_PADDING = 24;
const IOS_WEB_BOTTOM_COMFORT_SPACE = 18;

export default function BoardWriteScreen() {
  const { t } = useTranslation(['posts', 'common']);
  const insets = useSafeAreaInsets();
  const { height: iosWebViewportHeight, isIOSWeb } = useIOSWebViewport();
  const { postId } = useLocalSearchParams<{ postId?: string | string[] }>();
  const editingBoardUUID = Array.isArray(postId) ? postId[0] : postId;
  const isEditMode = Boolean(editingBoardUUID);
  const { user, isInitializing } = useAuth();
  const editorRef = React.useRef<PostEditorHandle>(null);
  const [title, setTitle] = React.useState('');
  const [contentHtml, setContentHtml] = React.useState('');
  const [contentText, setContentText] = React.useState('');
  const [imageUrl, setImageUrl] = React.useState<string | null>(null);
  const [category, setCategory] = React.useState<Option>(DEFAULT_BOARD_OPTION);
  const [exitDialogOpen, setExitDialogOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isPrefillLoading, setIsPrefillLoading] = React.useState(false);
  const [prefillErrorKey, setPrefillErrorKey] = React.useState<PrefillErrorKey | null>(null);
  const [initialFormState, setInitialFormState] =
    React.useState<InitialFormState>(DEFAULT_FORM_STATE);

  const isLoggedIn = Boolean(user);
  const isDirty =
    title.trim() !== initialFormState.title ||
    contentText.trim() !== initialFormState.contentText ||
    imageUrl !== initialFormState.imageUrl ||
    category?.value !== initialFormState.categoryValue;
  const canSubmit = title.trim().length > 0 && contentText.trim().length > 0;

  const loadBoardForEdit = React.useCallback(async () => {
    if (!editingBoardUUID || !user) return;

    setIsPrefillLoading(true);
    setPrefillErrorKey(null);

    try {
      const board = await getBoardDetail(editingBoardUUID);

      if (!board.canEdit) {
        setPrefillErrorKey('write.noEditPermission');
        return;
      }

      const normalizedHtml = normalizePostContent(board.content);
      const nextImageUrl = board.imageUrl ?? getFirstImageUrlFromHtml(normalizedHtml);
      const editorHtml = removeImageNodesFromHtml(normalizedHtml);
      const normalizedText = htmlToPlainText(editorHtml);
      const nextCategory = getBoardOptionFromCategory(board.communityCategory);

      setTitle(board.title);
      setContentHtml(editorHtml);
      setContentText(normalizedText);
      setImageUrl(nextImageUrl);
      setCategory(nextCategory);
      setInitialFormState({
        title: board.title.trim(),
        contentText: normalizedText,
        imageUrl: nextImageUrl,
        categoryValue: nextCategory.value,
      });
    } catch {
      setPrefillErrorKey('detail.loadError');
    } finally {
      setIsPrefillLoading(false);
    }
  }, [editingBoardUUID, user]);

  useFocusEffect(
    React.useCallback(() => {
      if (isInitializing) return;
      if (!isEditMode) return;
      if (!user) return;
      void loadBoardForEdit();
    }, [isEditMode, isInitializing, loadBoardForEdit, user])
  );

  // 뒤로가기 버튼 클릭
  const handleBackPress = React.useCallback(() => {
    if (isSubmitting) return true;

    if (!isLoggedIn || !isDirty) {
      router.back();
      return true;
    }

    editorRef.current?.blur();
    Keyboard.dismiss();
    setExitDialogOpen(true);
    return true;
  }, [isDirty, isLoggedIn, isSubmitting]);

  useFocusEffect(
    React.useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', handleBackPress);

      return () => {
        subscription.remove();
      };
    }, [handleBackPress])
  );

  // 페이지 나가기 확인
  const handleDiscard = React.useCallback(() => {
    setExitDialogOpen(false);
    router.back();
  }, []);

  // 게시글 작성 완료 버튼 클릭
  const handleSubmit = React.useCallback(async () => {
    if (!user) {
      router.push('/login');
      return;
    }

    const latestContentHtml = await editorRef.current?.getHtml();
    const latestContentText = await editorRef.current?.getText();
    const nextTitle = title.trim();
    const submitContent = buildSubmitContent({
      html: latestContentHtml ?? contentHtml,
      imageUrl,
      text: latestContentText ?? contentText,
    });

    if (!nextTitle) {
      showAlert(t('write.titleRequired'));
      return;
    }

    if (!submitContent.text || !submitContent.source) {
      showAlert(t('write.contentRequired'));
      return;
    }

    setIsSubmitting(true);

    try {
      const requestBody = {
        title: nextTitle,
        content: submitContent.storage,
        contentPreview: submitContent.preview,
        imageUrl,
        published: true,
        communityCategory: mapBoardOptionToCategory(category),
      };

      if (isEditMode && editingBoardUUID) {
        await updateBoard(editingBoardUUID, requestBody);

        setExitDialogOpen(false);
        router.back();
        return;
      }

      const nextBoard = await createBoard(requestBody);
      const nextBoardCategory = nextBoard.communityCategory === 'FREE' ? 'free' : 'info';

      setExitDialogOpen(false);
      router.replace(`/posts/${nextBoard.uuid}?boardCategory=${nextBoardCategory}`);
    } catch {
      showAlert(
        isEditMode ? t('write.updateFailed') : t('write.createFailed'),
        t('common:errors.tryAgainLater')
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [category, contentHtml, contentText, editingBoardUUID, imageUrl, isEditMode, t, title, user]);

  const handleLoginPress = React.useCallback(() => {
    router.push('/login');
  }, []);

  if (isInitializing || (isEditMode && isPrefillLoading)) {
    return (
      <LoadingView
        topInset={insets.top}
        bottomInset={insets.bottom}
        message={isEditMode ? t('write.loadingPost') : t('write.checkingUser')}
      />
    );
  }

  if (prefillErrorKey) {
    return (
      <ErrorView
        topInset={insets.top}
        bottomInset={insets.bottom}
        message={t(prefillErrorKey)}
        onConfirm={() => {
          if (router.canGoBack()) {
            router.back();
            return;
          }

          router.replace('/');
        }}
      />
    );
  }

  return (
    <View
      className="flex-1 bg-white"
      style={[
        { paddingTop: insets.top },
        isIOSWeb && iosWebViewportHeight
          ? ({
              height: iosWebViewportHeight,
              maxHeight: iosWebViewportHeight,
              overflow: 'hidden',
            } as ViewStyle)
          : null,
      ]}
    >
      <View className="px-4 pt-4">
        <Pressable
          onPress={handleBackPress}
          className="flex-row items-center gap-1 self-start"
          accessibilityRole="button"
          accessibilityLabel={t('detail.back')}
        >
          <ArrowLeftIcon className="text-black" />
          <Text className="text-black text-body03">{t('detail.back')}</Text>
        </Pressable>
      </View>

      {isLoggedIn ? (
        <WriteForm
          isEditMode={isEditMode}
          title={title}
          contentHtml={contentHtml}
          imageUrl={imageUrl}
          category={category}
          canSubmit={canSubmit}
          isSubmitting={isSubmitting}
          editorRef={editorRef}
          onTitleChange={setTitle}
          onContentChange={({ html, text }) => {
            setContentHtml(html);
            setContentText(text);
          }}
          onCategoryChange={setCategory}
          onImageUrlChange={setImageUrl}
          onSubmit={handleSubmit}
          bottomInset={insets.bottom}
          isIOSWeb={isIOSWeb}
        />
      ) : (
        <LoggedOutView bottomInset={insets.bottom} onLoginPress={handleLoginPress} />
      )}

      <Dialog open={exitDialogOpen} onOpenChange={setExitDialogOpen}>
        <DialogContent className="mx-6 w-[320px] max-w-[320px] gap-4 rounded-xl border-none py-[24px]">
          <DialogHeader className="gap-1">
            <DialogTitle className="text-center text-black text-body03">
              {isEditMode ? t('write.exitDialog.editTitle') : t('write.exitDialog.createTitle')}
            </DialogTitle>
            <DialogDescription className="text-center text-grey-80 text-body06">
              {isEditMode
                ? t('write.exitDialog.editDescription')
                : t('write.exitDialog.createDescription')}
            </DialogDescription>
          </DialogHeader>

          <View className="flex-row gap-2">
            <Pressable
              onPress={() => setExitDialogOpen(false)}
              className="h-[36px] flex-1 items-center justify-center rounded-xl bg-grey-10"
            >
              <Text className="text-black text-body06">{t('common:actions.cancel')}</Text>
            </Pressable>

            <Pressable
              onPress={handleDiscard}
              className="h-[36px] flex-1 items-center justify-center rounded-xl bg-error"
            >
              <Text className="text-white text-body06">{t('write.exitDialog.discard')}</Text>
            </Pressable>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}

function LoadingView({
  topInset,
  bottomInset,
  message,
}: {
  topInset: number;
  bottomInset: number;
  message: string;
}) {
  return (
    <View className="flex-1 bg-white" style={{ paddingTop: topInset }}>
      <View className="flex-1 items-center justify-center gap-3">
        <ActivityIndicator />
        <Text className="text-grey-40 text-body05">{message}</Text>
      </View>
      <View style={{ paddingBottom: bottomInset }}>
        <Footer />
      </View>
    </View>
  );
}

function ErrorView({
  topInset,
  bottomInset,
  message,
  onConfirm,
}: {
  topInset: number;
  bottomInset: number;
  message: string;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-1 bg-white" style={{ paddingTop: topInset }}>
      <View className="flex-1 items-center justify-center gap-4 px-4">
        <Text className="text-center text-black text-body04">{message}</Text>
        <Button onPress={onConfirm} className="rounded-xl px-5">
          <Text>{t('actions.confirm')}</Text>
        </Button>
      </View>
      <View style={{ paddingBottom: bottomInset }}>
        <Footer />
      </View>
    </View>
  );
}

function WriteForm({
  isEditMode,
  title,
  contentHtml,
  imageUrl,
  category,
  canSubmit,
  isSubmitting,
  editorRef,
  onTitleChange,
  onContentChange,
  onCategoryChange,
  onImageUrlChange,
  onSubmit,
  bottomInset,
  isIOSWeb,
}: WriteFormProps) {
  const { t } = useTranslation(['posts', 'common']);
  const { isKeyboardUp } = useKeyboard();
  const submittingLabel = isEditMode ? t('write.updating') : t('write.creating');
  const previousKeyboardStateRef = React.useRef(false);
  const iosWebBottomInset = isIOSWeb
    ? Math.max(bottomInset, IOS_WEB_BOTTOM_COMFORT_SPACE)
    : bottomInset;
  const iosWebContentBottomPadding = iosWebBottomInset + 24;

  React.useEffect(() => {
    if (previousKeyboardStateRef.current && !isKeyboardUp) {
      editorRef.current?.blur();
    }

    previousKeyboardStateRef.current = isKeyboardUp;
  }, [editorRef, isKeyboardUp]);

  const formFields = (
    <>
      <View className="z-20 gap-3.5">
        <Input
          value={title}
          onChangeText={onTitleChange}
          placeholder={t('write.titlePlaceholder')}
          className="h-[40px] rounded-xl border-grey-10 bg-white px-3 text-black text-body03"
          maxLength={100}
        />

        <BoardDropdown value={category} onChange={onCategoryChange} />
      </View>

      <View className="z-0 mt-3.5 h-[360px] overflow-hidden rounded-xl border border-grey-10 bg-white">
        <PostEditor
          ref={editorRef}
          initialHtml={contentHtml}
          onChange={onContentChange}
          placeholder={t('write.contentPlaceholder')}
        />
      </View>

      <PostImageUploadPreviewV3 imageUrl={imageUrl} onImageUrlChange={onImageUrlChange} />
    </>
  );

  const submitButton = !isKeyboardUp ? (
    <View
      className="px-4 pb-4"
      style={{ paddingBottom: isIOSWeb ? iosWebBottomInset : bottomInset || 16 }}
    >
      <Button
        variant={canSubmit ? 'default' : 'muted'}
        disabled={!canSubmit || isSubmitting}
        onPress={onSubmit}
        className={cn('h-[40px] rounded-xl', canSubmit ? 'bg-blue-35' : 'bg-grey-02')}
      >
        <Text className={cn('text-body05', canSubmit ? 'text-white' : 'text-grey-40')}>
          {isSubmitting ? submittingLabel : t('common:actions.done')}
        </Text>
      </Button>
    </View>
  ) : null;

  if (isIOSWeb) {
    return (
      <View className="flex-1 bg-white" style={{ overflow: 'hidden' } as ViewStyle}>
        <ScrollView
          className="flex-1 px-4"
          contentContainerStyle={{
            paddingBottom: isKeyboardUp ? 16 : iosWebContentBottomPadding,
            paddingTop: IOS_WEB_FORM_TOP_PADDING,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {formFields}
        </ScrollView>

        {submitButton}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-white">
      <View
        className="flex-1 px-4"
        style={{
          paddingBottom: isKeyboardUp ? 16 : bottomInset + 64,
          paddingTop: 32,
        }}
      >
        {formFields}
      </View>

      {submitButton}
    </View>
  );
}

function useIOSWebViewport() {
  const [state, setState] = React.useState(() => ({
    height: null as number | null,
    isIOSWeb: false,
  }));

  React.useEffect(() => {
    if (Platform.OS !== 'web') return;

    const userAgent = window.navigator.userAgent;
    const isIOSDevice =
      /iPad|iPhone|iPod/.test(userAgent) ||
      (userAgent.includes('Macintosh') && window.navigator.maxTouchPoints > 1);

    if (!isIOSDevice) return;

    const updateViewportHeight = () => {
      setState({
        height: Math.round(window.visualViewport?.height ?? window.innerHeight),
        isIOSWeb: true,
      });
    };

    updateViewportHeight();
    window.visualViewport?.addEventListener('resize', updateViewportHeight);
    window.visualViewport?.addEventListener('scroll', updateViewportHeight);
    window.addEventListener('orientationchange', updateViewportHeight);

    return () => {
      window.visualViewport?.removeEventListener('resize', updateViewportHeight);
      window.visualViewport?.removeEventListener('scroll', updateViewportHeight);
      window.removeEventListener('orientationchange', updateViewportHeight);
    };
  }, []);

  return state;
}

function PostImageUploadPreviewV3({
  imageUrl,
  onImageUrlChange,
}: {
  imageUrl: string | null;
  onImageUrlChange: (value: string | null) => void;
}) {
  const { t } = useTranslation('posts');
  const { isLoading, error, pickAndUpload } = useImageUpload('COMMUNITY_POST');

  const handleUploadPress = React.useCallback(async () => {
    const uploadedUrl = await pickAndUpload();
    if (uploadedUrl) onImageUrlChange(uploadedUrl);
  }, [onImageUrlChange, pickAndUpload]);

  return (
    <View className="mt-3.5">
      <View className="flex-row items-center gap-3">
        <Button
          variant="muted"
          disabled={isLoading}
          onPress={handleUploadPress}
          className="h-[92px] w-[112px] rounded-xl border border-grey-10 bg-grey-02 px-2 py-0"
        >
          <Text className="text-center text-grey-40 text-caption02" numberOfLines={2}>
            {isLoading ? t('write.image.uploading') : t('write.image.upload')}
          </Text>
        </Button>

        <View className="relative h-[92px] w-[92px] items-center justify-center overflow-hidden rounded-xl border border-grey-10 bg-grey-02">
          {imageUrl ? (
            <>
              <Image source={{ uri: imageUrl }} className="h-full w-full" resizeMode="cover" />
              <Pressable
                onPress={() => onImageUrlChange(null)}
                className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-black/70"
                accessibilityRole="button"
                accessibilityLabel={t('write.image.remove')}
              >
                <Text className="text-[14px] font-bold leading-[16px] text-white">X</Text>
              </Pressable>
            </>
          ) : (
            <Text className="text-grey-30 text-caption02">{t('write.image.preview')}</Text>
          )}
        </View>
      </View>

      {error ? <Text className="mt-2 text-error text-caption02">{error}</Text> : null}
    </View>
  );
}

export function PostImageUploadPreviewV2({
  imageUrl,
  onImageUrlChange,
}: {
  imageUrl: string | null;
  onImageUrlChange: (value: string | null) => void;
}) {
  const { t } = useTranslation('posts');
  const { isLoading, error, pickAndUpload } = useImageUpload('COMMUNITY_POST');

  const handleUploadPress = React.useCallback(async () => {
    const uploadedUrl = await pickAndUpload();
    if (uploadedUrl) onImageUrlChange(uploadedUrl);
  }, [onImageUrlChange, pickAndUpload]);

  return (
    <View className="mt-3.5">
      <View className="flex-row items-center gap-3">
        <Button
          variant="muted"
          disabled={isLoading}
          onPress={handleUploadPress}
          className="h-[92px] w-[112px] rounded-xl border border-grey-10 bg-grey-02 px-2 py-0"
        >
          <Text className="text-center text-grey-40 text-caption02" numberOfLines={2}>
            {isLoading ? t('write.image.uploading') : t('write.image.upload')}
          </Text>
        </Button>

        <View className="relative h-[92px] w-[92px] items-center justify-center overflow-hidden rounded-xl border border-grey-10 bg-grey-02">
          {imageUrl ? (
            <>
              <Image source={{ uri: imageUrl }} className="h-full w-full" resizeMode="cover" />
              <Pressable
                onPress={() => onImageUrlChange(null)}
                className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-black/70"
                accessibilityRole="button"
                accessibilityLabel={t('write.image.remove')}
              >
                <Text className="text-[16px] font-bold leading-[18px] text-white">×</Text>
              </Pressable>
            </>
          ) : (
            <Text className="text-grey-30 text-caption02">{t('write.image.preview')}</Text>
          )}
        </View>
      </View>

      {error ? <Text className="mt-2 text-error text-caption02">{error}</Text> : null}
    </View>
  );
}

type BoardDropdownProps = {
  value: Option;
  onChange: (value: Option) => void;
};

function BoardDropdown({ value, onChange }: BoardDropdownProps) {
  const { t } = useTranslation('posts');
  const [isWebMenuOpen, setIsWebMenuOpen] = React.useState(false);
  const selectedOption =
    BOARD_OPTIONS.find((option) => option.value === value?.value) ?? DEFAULT_BOARD_OPTION;
  const selectedLabel = getBoardOptionLabel(selectedOption);

  function getBoardOptionLabel(option: BoardOption) {
    return t(BOARD_OPTION_LABEL_KEYS[option.value as BoardOptionValue]);
  }

  if (Platform.OS === 'web') {
    return (
      <View style={webBoardDropdownContainerStyle}>
        <Pressable
          onPress={() => setIsWebMenuOpen((previous) => !previous)}
          accessibilityRole="button"
          accessibilityLabel={t('write.selectBoard')}
          className="h-[40px] flex-row items-center rounded-xl border border-grey-10 bg-white px-3"
        >
          <Text className="flex-1 text-blue-20 text-body03" numberOfLines={1}>
            {selectedLabel}
          </Text>
          <ArrowDownIcon size={24} className="text-grey-30" />
        </Pressable>

        {isWebMenuOpen ? (
          <View style={webBoardDropdownMenuStyle}>
            {BOARD_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                onPress={() => {
                  onChange(option);
                  setIsWebMenuOpen(false);
                }}
                style={webBoardDropdownItemStyle}
              >
                <Text className="text-black text-body03">{getBoardOptionLabel(option)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        <View className="h-[40px] flex-row items-center rounded-xl border border-grey-10 bg-white px-3">
          <Text className="flex-1 text-blue-20 text-body03" numberOfLines={1}>
            {selectedLabel}
          </Text>
          <ArrowDownIcon size={24} className="text-grey-30" />
        </View>
      </DropdownMenu.Trigger>

      <DropdownMenu.Content>
        {BOARD_OPTIONS.map((option) => (
          <DropdownMenu.Item key={option.value} onSelect={() => onChange(option)}>
            <DropdownMenu.ItemTitle>{getBoardOptionLabel(option)}</DropdownMenu.ItemTitle>
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

const webBoardDropdownContainerStyle: ViewStyle = {
  position: 'relative',
  zIndex: 100,
};

const webBoardDropdownMenuStyle: ViewStyle = {
  backgroundColor: '#FFFFFF',
  elevation: 8,
  left: 0,
  overflow: 'hidden',
  paddingBottom: 8,
  paddingTop: 8,
  position: 'absolute',
  shadowColor: '#111111',
  shadowOffset: {
    width: 0,
    height: 12,
  },
  shadowOpacity: 0.14,
  shadowRadius: 24,
  top: 40,
  width: 200,
  zIndex: 110,
};

const webBoardDropdownItemStyle: ViewStyle = {
  alignItems: 'center',
  backgroundColor: '#FFFFFF',
  display: 'flex',
  flexDirection: 'row',
  height: 44,
  paddingLeft: 14,
  paddingRight: 14,
};

function LoggedOutView({ bottomInset, onLoginPress }: LoggedOutViewProps) {
  const { t } = useTranslation('posts');
  return (
    <View className="flex-1 justify-between bg-white">
      <View className="flex-1 items-center justify-center px-4 pb-16">
        <InfoOutlineIcon size={24} className="text-grey-20" />
        <Text className="mt-3 text-grey-30 text-body03">{t('loginRequired.message')}</Text>

        <Button onPress={onLoginPress} className="mt-10 h-[40px] w-full rounded-xl bg-blue-35">
          <Text className="text-white text-body05">{t('loginRequired.button')}</Text>
        </Button>
      </View>

      <View style={{ paddingBottom: bottomInset }}>
        <Footer />
      </View>
    </View>
  );
}

function mapBoardOptionToCategory(category: Option): Exclude<CommunityCategory, 'ALL'> {
  const value = category?.value as BoardOptionValue | undefined;
  return value === 'free' ? 'FREE' : 'NOTICE';
}

function getBoardOptionFromCategory(category?: CommunityCategory | null): BoardOption {
  return category === 'FREE' ? BOARD_OPTIONS[1] : DEFAULT_BOARD_OPTION;
}

function appendUploadedImageToContent(contentHtml: string, imageUrl: string | null) {
  if (!imageUrl) return contentHtml;
  if (htmlIncludesImageUrl(contentHtml, imageUrl)) return contentHtml;

  const escapedUrl = escapeHtml(imageUrl);
  // i18n-ignore-start: 서버에 저장되는 본문 HTML의 대체 텍스트라 언어와 상관없이 한국어로 둔다
  return `${contentHtml}<figure><img src="${escapedUrl}" alt="게시글 이미지" /></figure>`;
  // i18n-ignore-end
}

function buildSubmitContent({
  html,
  imageUrl,
  text,
}: {
  html: string;
  imageUrl: string | null;
  text: string;
}): SubmitContent {
  const trimmedHtml = html.trim();
  const contentWithoutAttachedImages = removeImageNodesFromHtml(trimmedHtml);
  const plainTextFromHtml = htmlToPlainText(contentWithoutAttachedImages);
  const trimmedText = text.trim() || plainTextFromHtml;
  const source = plainTextFromHtml ? contentWithoutAttachedImages : trimmedText;
  const contentBase = source;
  const contentWithImage = imageUrl
    ? appendUploadedImageToContent(contentBase, imageUrl)
    : contentBase;

  return {
    preview: buildContentPreview(trimmedText),
    source,
    storage: serializePostContentForStorage(contentWithImage),
    text: trimmedText,
  };
}

function htmlToPlainText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .trim();
}

function getFirstImageUrlFromHtml(html: string) {
  const imageMatch = html.match(/<img\b[^>]*\bsrc=(["'])(.*?)\1/i);
  return imageMatch?.[2] ? decodeHtmlAttribute(imageMatch[2]) : null;
}

function htmlIncludesImageUrl(html: string, imageUrl: string) {
  return getImageUrlsFromHtml(html).includes(imageUrl);
}

function getImageUrlsFromHtml(html: string) {
  return Array.from(html.matchAll(/<img\b[^>]*\bsrc=(["'])(.*?)\1/gi))
    .map((match) => decodeHtmlAttribute(match[2] ?? ''))
    .filter(Boolean);
}

function removeImageNodesFromHtml(html: string) {
  return html
    .replace(
      /<figure\b[^>]*>\s*<img\b[^>]*>\s*(?:<figcaption\b[^>]*>[\s\S]*?<\/figcaption>\s*)?<\/figure>/gi,
      ''
    )
    .replace(/<img\b[^>]*>/gi, '')
    .trim();
}

function decodeHtmlAttribute(value: string) {
  return value
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}
