import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type ImageSourcePropType, type ScrollViewInstance } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BottomBar } from '@/components/bottom-bar';
import { FilterLabel } from '@/components/filter-label';
import { useElasticGrid } from '@/hooks/use-elastic-grid';
import { cardSource, pickText, useCards, useCategories } from '@/hooks/use-board-data';
import { notify } from '@/services/notify';
import { createCard, createCategory, deleteCard, deleteCategory, errorMessage, listCards, suggestCards, suggestImages, updateCard, updateCategory, uploadCardImage, type Card, type Category, type ImageSuggestion, type PickedImage } from '@/services/api';
import { useUi } from '@/store/ui-context';

const filterImages:Record<string,ImageSourcePropType>={breakfast:require('@/assets/figma/child-board/filters/breakfast.png'),dinner:require('@/assets/figma/child-board/filters/dinner.png'),vacation:require('@/assets/figma/child-board/filters/vacation.png')};
const filterImageNames: Record<string, string> = {
  breakfast: 'breakfast',
  'bữa sáng': 'breakfast',
  'ăn sáng': 'breakfast',
  dinner: 'dinner',
  'bữa tối': 'dinner',
  'ăn tối': 'dinner',
  vacation: 'vacation',
  'du lịch': 'vacation',
  'kỳ nghỉ': 'vacation',
};
function filterImageFor(category: Category): ImageSourcePropType | undefined {
  for (const name of [category.name_en, category.name_vi]) {
    const normalized = name?.normalize('NFC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
    if (normalized && filterImageNames[normalized]) return filterImages[filterImageNames[normalized]];
  }
  return undefined;
}
function CardImage({card,style}:{card:Card;style:any}){return card.image_url?<Image source={cardSource(card)} style={style}/>:<View style={[style,{alignItems:'center',justifyContent:'center'}]}><MaterialIcons name="image" size={36} color="#f7659c" style={{opacity:.5}}/></View>}
function ListStatus({loading,failed,empty,onRetry}:{loading:boolean;failed:boolean;empty:boolean;onRetry:()=>void}){const text={color:'#fff',fontFamily:'Nunito_800ExtraBold',fontSize:14,textAlign:'center' as const,textShadowColor:'#f55c97',textShadowRadius:3};if(loading&&empty)return <View style={{width:'100%',paddingVertical:28,alignItems:'center'}}><ActivityIndicator color="#fff"/></View>;if(failed)return <Pressable accessibilityRole="button" onPress={onRetry} style={{width:'100%',paddingVertical:28}}><Text style={text}>Could not load the cards. Tap to try again.</Text></Pressable>;if(empty&&!loading)return <View style={{width:'100%',paddingVertical:28}}><Text style={text}>No cards in this category yet.</Text></View>;return null}
function speakText(text: string, language: 'vi' | 'en') {
  const value = text.trim();
  if (!value) return;
  void Speech.stop().finally(() => {
    Speech.speak(value, { language: language === 'vi' ? 'vi-VN' : 'en-US', rate: 0.82 });
  });
}
function cardRows<T>(items: readonly T[], columns: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / columns) }, (_, index) =>
    items.slice(index * columns, index * columns + columns),
  );
}

function Filters({ categories, value, onChange, parent, onLongPress }: {
  categories: Category[];
  value: string | null;
  onChange: (id: string | null) => void;
  parent: boolean;
  onLongPress?: (category: Category) => void;
}) {
  const { language } = useUi();
  const [width, setWidth] = useState(0);
  const gap = 10;
  const inset = parent ? 14 : 0;
  const itemWidth = Math.max(0, (width - inset * 2 - gap * 2) / 3);

  return (
    <View
      style={parent ? p.filterRow : s.filterRow}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ width: '100%', height: parent ? 56 : '100%' }}
        contentContainerStyle={{ gap }}
      >
        {categories.map((category) => {
          const image = filterImageFor(category);
          const selected = value === category.id;
          const label = pickText(category.name_vi, category.name_en, language);
          return (
            <Pressable
              key={category.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(selected ? null : category.id)}
              onLongPress={onLongPress ? () => onLongPress(category) : undefined}
              style={[
                parent ? p.filter : s.filter,
                { width: itemWidth, flex: 0, backgroundColor: image ? undefined : '#f76ea2' },
                selected && (parent ? p.filterActive : s.filterActive),
              ]}
            >
              {image ? (
                <Image source={image} style={parent ? p.filterImage : s.filterImage} />
              ) : null}
              <View
                pointerEvents="none"
                style={[
                  parent ? p.filterOverlay : s.filterOverlay,
                  selected && (parent ? p.filterOverlayActive : s.filterOverlayActive),
                ]}
              />
              <FilterLabel label={label} selected={selected} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}


export default function Board(){const {role}=useUi();return role==='Child'?<ChildBoard/>:<ParentBoard/>;}

function ParentBoard() {
  const { language, gridSize } = useUi();
  const gridBounce = useElasticGrid();
  const [gridWidth, setGridWidth] = useState(0);
  const [gridHeight, setGridHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [addPressed, setAddPressed] = useState(false);
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [editCard, setEditCard] = useState<Card | null>(null);
  const [editCategory, setEditCategory] = useState<Category | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [deletingCategory, setDeletingCategory] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [filter, setFilter] = useState<string | null>(null);
  const { categories, reload: reloadCategories } = useCategories();
  const { cards: visible, reload: reloadCards, loading, failed } = useCards(filter);
  const gridGap = gridWidth * 0.025;
  const cardSize = (gridWidth * 0.92 - gridGap * (gridSize - 1)) / gridSize;
  const denseGrid = gridSize === 6;
  const denseFontSize = cardSize > 0 ? Math.min(12, cardSize * 0.19) : 12;
  const canScroll = contentHeight > gridHeight + 1;
  const toggleSelection = (id: string) =>
    setSelected((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id]);
  const confirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    const results = await Promise.allSettled(selected.map((id) => deleteCard(id)));
    const deletedIds = new Set(selected.filter((_, index) => results[index].status === 'fulfilled'));
    const failed = results.find((result) => result.status === 'rejected');
    setSelected((items) => items.filter((id) => !deletedIds.has(id)));
    setDeleteConfirmOpen(false);
    setDeleting(false);
    if (deletedIds.size) reloadCards();
    if (failed?.status === 'rejected') notify('Could not delete all cards', errorMessage(failed.reason));
  };

  const confirmDeleteCategory = async () => {
    if (!categoryToDelete || deletingCategory) return;
    setDeletingCategory(true);
    try {
      await deleteCategory(categoryToDelete.id);
      if (filter === categoryToDelete.id) setFilter(null);
      setCategoryToDelete(null);
      reloadCategories();
      reloadCards();
    } catch (error) {
      notify('Could not delete category', errorMessage(error));
    } finally {
      setDeletingCategory(false);
    }
  };

  return (
    <AppBackground>
      <View style={p.root}>
        <View style={p.header}>
          <SafeAreaView edges={['top']} style={p.headerSafe}>
            <View style={p.controls}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add card or category"
                onPressIn={() => setAddPressed(true)}
                onPressOut={() => setAddPressed(false)}
                onPress={() => setMenuOpen((open) => !open)}
                style={({ pressed }) => [p.control, p.addControl, (pressed || menuOpen) && p.addControlOpen, pressed && p.controlPressed]}
              >
                <Text style={[p.controlGlyph, p.plusGlyph, (addPressed || menuOpen) && p.plusGlyphOpen]}>+</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete selected cards"
                onPress={() => {
                  setMenuOpen(false);
                  if (!selected.length) {
                    notify('Delete cards', 'Hold a card to select it first.');
                    return;
                  }
                  setDeleteConfirmOpen(true);
                }}
                style={({ pressed }) => [p.control, pressed && p.controlPressed]}
              >
                <Text style={p.controlGlyph}>×</Text>
              </Pressable>
              {menuOpen && (
                <View style={p.addMenu}>
                  <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); setAddCardOpen(true); }} style={p.menuItem}>
                    <Text numberOfLines={1} style={p.menuText}>Add new card</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); setAddCategoryOpen(true); }} style={p.menuItem}>
                    <Text numberOfLines={1} style={p.menuText}>Add new category</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </SafeAreaView>
        </View>
        <SafeAreaView edges={['left', 'right']} style={p.board}>
          <View style={p.hint}><Text style={p.hintText}>Tap a card to edit · Hold a card or group</Text></View>
          <Filters
            categories={categories}
            value={filter}
            onChange={setFilter}
            parent
            onLongPress={(category) => {
              if (category.is_builtin) notify('Built-in category', 'Built-in categories cannot be edited or deleted.');
              else setEditCategory(category);
            }}
          />
          <Animated.ScrollView
            style={[p.gridViewport, { transform: [{ translateY: gridBounce.translateY }] }]}
            {...(!canScroll ? gridBounce.panHandlers : {})}
            onLayout={(event) => {
              setGridWidth(event.nativeEvent.layout.width);
              setGridHeight(event.nativeEvent.layout.height);
            }}
            onContentSizeChange={(_, height) => setContentHeight(height)}
            contentContainerStyle={[p.grid, { rowGap: gridGap, paddingVertical: gridGap }]}
            showsVerticalScrollIndicator={false}
            scrollEnabled={canScroll}
            bounces
            overScrollMode="never"
          >
            <ListStatus loading={loading} failed={failed} empty={visible.length === 0} onRetry={reloadCards} />
            {cardRows(visible, gridSize).map((row, rowIndex) => (
              <View key={rowIndex} style={[p.gridRow, { columnGap: gridGap }]}>
                {row.map((card) => {
                  const label = pickText(card.label_vi, card.label_en, language);
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Select ${label}`}
                      key={card.id}
                      onLongPress={() => {
                        if (card.is_builtin) {
                          notify('Cannot delete card', 'Built-in cards cannot be deleted.');
                          return;
                        }
                        toggleSelection(card.id);
                      }}
                      onPress={() => {
                        if (selected.length) {
                          if (!card.is_builtin) toggleSelection(card.id);
                          return;
                        }
                        if (card.is_builtin) notify('Built-in card', 'Built-in cards cannot be edited.');
                        else setEditCard(card);
                      }}
                      style={[p.card, { width: cardSize }, selected.includes(card.id) && p.cardSelected]}
                    >
                      <CardImage card={card} style={[p.symbol, denseGrid && p.symbolDense]} />
                      <Text
                        style={[p.word, denseGrid && p.wordDense, denseGrid && { fontSize: denseFontSize, lineHeight: denseFontSize * 1.05, height: cardSize * 0.4 }]}
                        numberOfLines={denseGrid ? 2 : undefined}
                        adjustsFontSizeToFit={denseGrid}
                        minimumFontScale={0.7}
                        maxFontSizeMultiplier={1.1}
                      >{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </Animated.ScrollView>
        </SafeAreaView>
      </View>
      <BottomBar active="board" />
      <Modal visible={deleteConfirmOpen} transparent animationType="fade" onRequestClose={() => { if (!deleting) setDeleteConfirmOpen(false); }}>
        <View style={p.deleteBackdrop}>
          <View style={p.deleteDialog}>
            <Text style={p.deleteTitle}>Delete {selected.length} {selected.length === 1 ? 'card' : 'cards'}?</Text>
            <Text style={p.deleteMessage}>The selected cards will be removed from your account.</Text>
            <View style={p.deleteActions}>
              <Pressable accessibilityRole="button" disabled={deleting} onPress={() => setDeleteConfirmOpen(false)} style={p.deleteCancel}>
                <Text style={p.deleteCancelText}>CANCEL</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={deleting} onPress={confirmDelete} style={p.deleteAccept}>
                <Text style={p.deleteAcceptText}>{deleting ? 'DELETING...' : 'DELETE'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <AddCardModal visible={addCardOpen} categories={categories} onClose={() => setAddCardOpen(false)} onCreated={reloadCards} />
      <AddCategoryModal visible={addCategoryOpen} onClose={() => setAddCategoryOpen(false)} onCreated={reloadCategories} />
      {editCard && <AddCardModal key={editCard.id} visible card={editCard} categories={categories} onClose={() => setEditCard(null)} onCreated={reloadCards} />}
      {editCategory && (
        <AddCategoryModal
          key={editCategory.id}
          visible
          category={editCategory}
          onClose={() => setEditCategory(null)}
          onCreated={() => { reloadCategories(); reloadCards(); }}
          onDelete={() => { setCategoryToDelete(editCategory); setEditCategory(null); }}
        />
      )}
      <Modal visible={!!categoryToDelete} transparent animationType="fade" onRequestClose={() => { if (!deletingCategory) setCategoryToDelete(null); }}>
        <View style={p.deleteBackdrop}>
          <View style={p.deleteDialog}>
            <Text style={p.deleteTitle}>Delete this category?</Text>
            <Text style={p.deleteMessage}>The category will be removed. Its cards are kept and become uncategorised.</Text>
            <View style={p.deleteActions}>
              <Pressable accessibilityRole="button" disabled={deletingCategory} onPress={() => setCategoryToDelete(null)} style={p.deleteCancel}>
                <Text style={p.deleteCancelText}>CANCEL</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={deletingCategory} onPress={confirmDeleteCategory} style={p.deleteAccept}>
                <Text style={p.deleteAcceptText}>{deletingCategory ? 'DELETING...' : 'DELETE'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </AppBackground>
  );
}

function PhotoPicker({uri,onPrev,onNext,onChoose}:{uri?:string|null;onPrev?:()=>void;onNext?:()=>void;onChoose?:()=>void}={}){return <View style={m.photoPicker}><Pressable accessibilityRole="button" accessibilityLabel="Previous photo" onPress={onPrev} style={m.photoArrowLeft}><MaterialIcons name="keyboard-arrow-left" size={47} color="#f7659c"/></Pressable><View style={m.photoPreview}>{uri?<Image source={{uri}} style={{width:'100%',height:'100%',resizeMode:'contain'}}/>:<MaterialIcons name="image" size={64} color="#f7659c"/>}</View><Pressable accessibilityRole="button" accessibilityLabel="Next photo" onPress={onNext} style={m.photoArrowRight}><MaterialIcons name="keyboard-arrow-right" size={47} color="#f7659c"/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Choose photo" onPress={onChoose} style={m.choosePhoto}><Text style={m.choosePhotoText}>Choose photo</Text></Pressable></View>}
function AddCardModal({visible,categories,onClose,onCreated,card:editing}:{visible:boolean;categories:Category[];onClose:()=>void;onCreated:()=>void;card?:Card}){const {language}=useUi();const originalCaption=editing?pickText(editing.label_vi,editing.label_en,language):'';const [caption,setCaption]=useState(originalCaption);const [categoryId,setCategoryId]=useState<string|null>(editing?.category_id??null);const [categoriesOpen,setCategoriesOpen]=useState(false);const [suggestions,setSuggestions]=useState<ImageSuggestion[]>([]);const [index,setIndex]=useState(0);const [photo,setPhoto]=useState<PickedImage|null>(null);const [busy,setBusy]=useState(false);
  const found=caption.trim()?suggestions:[];const list=[...(editing?.image_url?[{image_url:editing.image_url,arasaac_id:undefined as number|undefined}]:[]),...found];const category=categories.find(c=>c.id===categoryId);const categoryName=category?pickText(category.name_vi,category.name_en,language):'';
  useEffect(()=>{const q=caption.trim();if(!q)return;let cancelled=false;const timer=setTimeout(async()=>{try{const result=await suggestImages(q,language);if(!cancelled){setSuggestions(result);setIndex(0);}}catch{if(!cancelled)setSuggestions([]);}},500);return()=>{cancelled=true;clearTimeout(timer);};},[caption,language]);
  const step=(d:number)=>{setPhoto(null);setIndex(i=>list.length?(i+d+list.length)%list.length:0);};
  const choosePhoto=async()=>{const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:0.6});if(!r.canceled)setPhoto(r.assets[0]);};
  const saveEdit=async()=>{const text=caption.trim();if(!editing)return;if(!text){notify('Edit card','Please enter a caption.');return;}const changes:Parameters<typeof updateCard>[1]={};if(text!==originalCaption)Object.assign(changes,language==='vi'?{label_vi:text}:{label_en:text});if(categoryId!==(editing.category_id??null))changes.category_id=categoryId;if(!photo&&list[index]?.arasaac_id)changes.arasaac_id=list[index].arasaac_id;if(!Object.keys(changes).length&&!photo){onClose();return;}setBusy(true);try{if(Object.keys(changes).length)await updateCard(editing.id,changes);if(photo)await uploadCardImage(editing.id,photo);onCreated();onClose();}catch(e){notify('Could not save card',errorMessage(e));}finally{setBusy(false);}};
  const submit=async()=>{if(editing){await saveEdit();return;}const text=caption.trim();if(!text){notify('Add new card','Please enter a caption.');return;}setBusy(true);let card:Card;try{card=await createCard({...(language==='vi'?{label_vi:text}:{label_en:text}),category_id:categoryId??undefined,arasaac_id:!photo&&list[index]?list[index].arasaac_id:undefined});}catch(e){setBusy(false);notify('Could not add card',errorMessage(e));return;}
    if(photo){try{await uploadCardImage(card.id,photo);}catch(e){notify('Card added, but the photo was not saved',errorMessage(e));}}
    setBusy(false);setCaption('');setCategoryId(null);setPhoto(null);setSuggestions([]);onCreated();onClose();};
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}><View style={m.backdrop}><View style={m.card}><View style={m.cardTop}><Text style={m.modalTitle}>{editing?'Edit card':'Add new card'}</Text><Pressable accessibilityRole="button" accessibilityLabel={editing?'Close edit card':'Close add card'} onPress={onClose} style={m.close}><Text style={m.closeText}>×</Text></Pressable></View><PhotoPicker uri={photo?.uri??list[index]?.image_url} onPrev={()=>step(-1)} onNext={()=>step(1)} onChoose={choosePhoto}/><View style={m.form}><Text style={m.label}>Caption</Text><TextInput value={caption} onChangeText={setCaption} placeholder="Enter card caption..." placeholderTextColor="#a1a4b2" style={m.input}/><Text style={m.label}>Category</Text><Pressable accessibilityRole="button" accessibilityLabel="Choose category" onPress={()=>setCategoriesOpen(open=>!open)} style={m.select}><Text style={[m.selectText,!category&&m.placeholder]}>{categoryName||(editing?'No category':'Choose category...')}</Text><Text style={m.chevron}>{categoriesOpen?'⌃':'⌄'}</Text></Pressable></View><Pressable accessibilityRole="button" accessibilityLabel={editing?'Save card':'Add card'} disabled={busy} onPress={submit} style={[m.addButton,busy&&m.addButtonDisabled]}><Text style={m.addText}>{editing?'SAVE':'ADD'}</Text></Pressable>{categoriesOpen&&<ScrollView nestedScrollEnabled style={[m.categories,{maxHeight:136}]}><Pressable onPress={()=>{setCategoryId(null);setCategoriesOpen(false);}} style={m.category}><Text style={[m.categoryText,{opacity:.6}]}>No category</Text></Pressable>{categories.map(item=><Pressable key={item.id} onPress={()=>{setCategoryId(item.id);setCategoriesOpen(false);}} style={m.category}><Text style={m.categoryText}>{pickText(item.name_vi,item.name_en,language)}</Text></Pressable>)}</ScrollView>}</View></View></Modal>}
function AddCategoryModal({visible,onClose,onCreated,category:editing,onDelete}:{visible:boolean;onClose:()=>void;onCreated:()=>void;category?:Category;onDelete?:()=>void}){const {language}=useUi();const originalName=editing?pickText(editing.name_vi,editing.name_en,language):'';const [name,setName]=useState(originalName);const [busy,setBusy]=useState(false);const submit=async()=>{const text=name.trim();if(!text){notify(editing?'Edit category':'Add category','Please enter a name.');return;}if(editing&&text===originalName){onClose();return;}setBusy(true);try{const body=language==='vi'?{name_vi:text}:{name_en:text};if(editing)await updateCategory(editing.id,body);else await createCategory(body);setName('');onCreated();onClose();}catch(e){notify(editing?'Could not save category':'Could not add category',errorMessage(e));}finally{setBusy(false);}};return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}><View style={m.backdrop}><View style={[m.card,m.categoryCard,editing&&onDelete&&m.categoryCardEdit]}><View style={m.cardTop}><Text style={m.modalTitle}>{editing?'Edit category':'Add category'}</Text><Pressable accessibilityRole="button" accessibilityLabel={editing?'Close edit category':'Close add category'} onPress={onClose} style={m.close}><Text style={m.closeText}>×</Text></Pressable></View><PhotoPicker/><View style={m.categoryForm}><Text style={m.label}>Name</Text><TextInput value={name} onChangeText={setName} placeholder="Enter category name..." placeholderTextColor="#a1a4b2" style={m.input}/>{editing&&onDelete&&<Pressable accessibilityRole="button" accessibilityLabel="Delete category" onPress={onDelete} style={m.deleteLink}><Text style={m.deleteLinkText}>Delete category</Text></Pressable>}</View><Pressable accessibilityRole="button" accessibilityLabel={editing?'Save category':'Add category'} disabled={busy} onPress={submit} style={[m.addButton,busy&&m.addButtonDisabled]}><Text style={m.addText}>{editing?'SAVE':'ADD'}</Text></Pressable></View></View></Modal>}

function ChildBoard() {
  const { language, gridSize } = useUi();
  const { width, height } = useWindowDimensions();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const promptSize = Math.min(width * 0.09, height * 0.045);
  const logoSize = height * 0.09;
  const gridBounce = useElasticGrid();
  const sentenceScroll = useRef<ScrollViewInstance>(null);
  const [gridWidth, setGridWidth] = useState(0);
  const [gridHeight, setGridHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [selected, setSelected] = useState<Card[]>([]);
  const [aiRows, setAiRows] = useState<Card[][]>([]);
  const [aiStatus, setAiStatus] = useState<'empty' | 'rate_limited' | 'unavailable'>('empty');
  const [filter, setFilter] = useState<string | null>(null);
  const [keyboardMode, setKeyboardMode] = useState(mode === 'keyboard');
  const { categories } = useCategories();
  const { cards: visible, reload: reloadCards, loading, failed } = useCards(filter);
  const selectedKey = selected.map((card) => card.id).join(',');
  useEffect(() => {
    if (!selectedKey) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      suggestCards({ selected_ids: selectedKey.split(','), language }, controller.signal)
        .then((result) => { if (!cancelled) { setAiRows(result.rows); setAiStatus(result.status === 'rate_limited' || result.status === 'unavailable' ? result.status : 'empty'); } })
        .catch(() => { if (!cancelled) { setAiRows([]); setAiStatus('unavailable'); } });
    }, 1200);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [selectedKey, language]);
  const gridGap = gridWidth * 0.025;
  const cardSize = (gridWidth - gridGap * (gridSize - 1)) / gridSize;
  const denseGrid = gridSize === 6;
  const denseFontSize = cardSize > 0 ? Math.min(12, cardSize * 0.19) : 12;
  const cardHeight = gridSize === 3 && visible.length === 9 && gridHeight > 0
    ? Math.max(cardSize * 0.8, (gridHeight - gridGap * 3) / 3)
    : cardSize;
  const canScroll = contentHeight > gridHeight + 1;
  const suggestionCardWidth = Math.min(52, (width - 40) / 6);

  if (keyboardMode) return <ChildKeyboard onClose={() => setKeyboardMode(false)} />;
  const latest = selected[selected.length - 1];
  const pick = (card: Card) => {
    speakText(pickText(card.label_vi, card.label_en, language), language);
    setAiRows([]);
    setAiStatus('empty');
    setSelected((words) => [...words, card]);
  };
  const remove = (index: number) => { setAiRows([]); setSelected((words) => words.filter((_, item) => item !== index)); };

  return (
    <AppBackground>
      <SafeAreaView edges={['top', 'left', 'right']} style={s.childSafe}>
        <View style={s.childSentence}>
          {selected.length ? (
            <ScrollView
              ref={sentenceScroll}
              showsVerticalScrollIndicator={false}
              style={s.selectedScroll}
              contentContainerStyle={s.selectedSymbols}
              onContentSizeChange={() => sentenceScroll.current?.scrollToEnd({ animated: true })}
            >
              {selected.map((card, index) => {
                const label = pickText(card.label_vi, card.label_en, language);
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${label}`}
                    key={`${card.id}-${index}`}
                    onPress={() => remove(index)}
                    style={s.selectedChip}
                  >
                    <CardImage card={card} style={s.selectedImage} />
                    <Text style={s.selectedLabel}>{label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : <View />}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Speak selected sentence"
            disabled={!selected.length}
            onPress={() => speakText(selected.map((card) => pickText(card.label_vi, card.label_en, language)).join(' '), language)}
            style={[s.send, !selected.length && s.sendDisabled]}
          >
            <Text style={s.sendText}>→</Text>
          </Pressable>
        </View>
        {latest && aiRows.length ? (
          <View style={s.aiPanel}>
            {aiRows.map((row, index) => (
              <Pressable key={index} accessibilityRole="button" accessibilityLabel={`Use sentence ${row.map((card) => pickText(card.label_vi, card.label_en, language)).join(' ')}`} onPress={() => { setSelected(row); setAiRows([]); speakText(row.map((card) => pickText(card.label_vi, card.label_en, language)).join(' '), language); }} style={s.aiRow}>
                {row.map((card) => (
                  <View style={[s.aiCard, { width: suggestionCardWidth }]} key={card.id}>
                    <CardImage card={card} style={s.aiImage} />
                    <Text style={s.aiText} numberOfLines={2}>{pickText(card.label_vi, card.label_en, language)}</Text>
                  </View>
                ))}
              </Pressable>
            ))}
          </View>
        ) : latest ? (
          <View style={s.childIntro}>
            <Text style={[s.childPrompt, { fontSize: promptSize * 0.7, lineHeight: promptSize }]} numberOfLines={2}>
              {selected.length >= 6 ? 'Sentence is ready to speak' : aiStatus === 'rate_limited' ? 'AI is busy. Try again in a minute.' : aiStatus === 'unavailable' ? 'Could not load suggestions.' : 'No sentence suggestions yet'}
            </Text>
          </View>
        ) : (
          <View style={s.childIntro}>
            <Image source={require('@/assets/user/momotalk-logo-transparent.png')} style={[s.childLogo, { width: logoSize, height: logoSize }]} />
            <Text style={[s.childPrompt, { fontSize: promptSize, lineHeight: promptSize * 1.35 }]} numberOfLines={1} adjustsFontSizeToFit>
              Input your ideas
            </Text>
          </View>
        )}
        <Filters categories={categories} value={filter} onChange={setFilter} parent={false} />
        <Animated.ScrollView
          style={[s.childGridViewport, { transform: [{ translateY: gridBounce.translateY }] }]}
          {...(!canScroll ? gridBounce.panHandlers : {})}
          onLayout={(event) => {
            setGridWidth(event.nativeEvent.layout.width);
            setGridHeight(event.nativeEvent.layout.height);
          }}
          onContentSizeChange={(_, height) => setContentHeight(height)}
          contentContainerStyle={[s.childGrid, { rowGap: gridGap, paddingTop: gridGap }]}
          showsVerticalScrollIndicator={false}
          scrollEnabled={canScroll}
          bounces
          overScrollMode="never"
        >
          <ListStatus loading={loading} failed={failed} empty={visible.length === 0} onRetry={reloadCards} />
          {cardRows(visible, gridSize).map((row, rowIndex) => (
            <View key={rowIndex} style={[s.childGridRow, { columnGap: gridGap }]}>
              {row.map((card) => {
                const label = pickText(card.label_vi, card.label_en, language);
                return (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Select ${label}`} key={card.id} onPress={() => pick(card)} style={[s.childCard, { width: cardSize, height: cardHeight }]}>
                    <CardImage card={card} style={[s.childSymbol, denseGrid && s.childSymbolDense]} />
                    <Text
                      style={[s.childWord, denseGrid && s.childWordDense, denseGrid && { fontSize: denseFontSize, lineHeight: denseFontSize * 1.05, height: cardSize * 0.4 }]}
                      numberOfLines={denseGrid ? 2 : undefined}
                      adjustsFontSizeToFit={denseGrid}
                      minimumFontScale={0.7}
                      maxFontSizeMultiplier={1.1}
                    >{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Animated.ScrollView>
      </SafeAreaView>
      <BottomBar active="board" mode="child" onKeyboardPress={() => setKeyboardMode(true)} />
    </AppBackground>
  );
}
function ChildKeyboard({ onClose }: { onClose(): void }) {
  const { language } = useUi();
  const { width } = useWindowDimensions();
  const [typed, setTyped] = useState('');
  const [chosen, setChosen] = useState<Card[]>([]);
  const [matches, setMatches] = useState<Card[]>([]);
  const [aiRows, setAiRows] = useState<Card[][]>([]);
  const [aiStatus, setAiStatus] = useState<'empty' | 'rate_limited' | 'unavailable'>('empty');
  const normalized = /\s$/.test(typed) ? '' : (typed.match(/[^\s]+$/)?.[0] ?? '').toLowerCase();
  const chosenKey = chosen.map((card) => card.id).join(',');
  const labelOf = (card: Card) => pickText(card.label_vi, card.label_en, language);
  const lowerLabel = (card: Card) => labelOf(card).toLocaleLowerCase(language === 'vi' ? 'vi-VN' : 'en-US');
  const sentenceOf = (cards: Card[]) => cards.map((card, index) => index === 0 ? labelOf(card) : lowerLabel(card)).join(' ');
  useEffect(() => {
    if (!normalized) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      listCards({ q: normalized, limit: 8 })
        .then((cards) => { if (!cancelled) setMatches(cards); })
        .catch(() => { if (!cancelled) setMatches([]); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [normalized]);
  useEffect(() => {
    if (!chosenKey && !typed.trim()) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      suggestCards({ selected_ids: chosenKey ? chosenKey.split(',') : [], query: typed.trim().slice(-300), language }, controller.signal)
        .then((result) => { if (!cancelled) { setAiRows(result.rows); setAiStatus(result.status === 'rate_limited' || result.status === 'unavailable' ? result.status : 'empty'); } })
        .catch(() => { if (!cancelled) { setAiRows([]); setAiStatus('unavailable'); } });
    }, 1200);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [chosenKey, typed, language]);
  const add = (card: Card) => {
    setAiRows([]);
    setAiStatus('empty');
    setChosen((cards) => [...cards, card]);
    setTyped((text) => {
      const previous = text.replace(/[^\s]+$/, '').trimEnd();
      return `${previous} ${previous ? lowerLabel(card) : labelOf(card)} `.trimStart();
    });
    speakText(labelOf(card), language);
  };
  const editText = (text: string) => { setTyped(text); setChosen([]); setAiRows([]); setAiStatus('empty'); };
  return <AppBackground><SafeAreaView style={s.keyboardSafe}>
    <View pointerEvents="none" style={s.keyboardTopBand} />
    <ScrollView style={s.keyboardScroll} contentContainerStyle={s.keyboardContent} keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false}>
    <View style={s.keyboardInputArea}>
      <View style={s.keyboardSentence}>
        <TextInput value={typed} onChangeText={editText} multiline autoCapitalize="none" placeholder="Type your idea" placeholderTextColor="#f76ea2" autoFocus style={s.keyboardField} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Speak typed sentence" onPress={() => speakText(typed, language)} style={s.send}><Text style={s.sendText}>→</Text></Pressable>
    </View>
    <View style={s.keyboardAiRows} accessibilityLabel="AI sentence suggestions">{(chosenKey || typed.trim() ? aiRows.slice(0, 2) : []).map((row, rowIndex) =>
      <Pressable key={rowIndex} accessibilityRole="button" accessibilityLabel={`Use sentence ${sentenceOf(row)}`} onPress={() => { const sentence = sentenceOf(row); setChosen(row); setTyped(`${sentence} `); setAiRows([]); speakText(sentence, language); }} style={s.keyboardAiRow}>{row.map((card) =>
        <View key={card.id} style={[s.keyboardAiCard, { width: Math.min(64, (width - 52 - (row.length - 1) * 8) / row.length) }]}>
          <CardImage card={card} style={s.keyboardAiImage} /><Text style={s.keyboardAiText} numberOfLines={2}>{labelOf(card)}</Text>
        </View>)}</Pressable>)}
      {!!typed.trim() && !aiRows.length && aiStatus !== 'empty' && <Text style={s.keyboardChosen}>{aiStatus === 'rate_limited' ? 'AI is busy. Try again in a minute.' : 'Could not load suggestions.'}</Text>}
    </View>
    {normalized && <View style={s.keyboardSuggestionGrid} accessibilityLabel="Words matching typed text">
      {matches.map((card) => <Pressable accessibilityRole="button" accessibilityLabel={`Add ${labelOf(card)}`} key={card.id} onPress={() => add(card)} style={s.keyboardSuggestionCard}>
        <CardImage card={card} style={s.keyboardSuggestionImage} /><Text style={s.keyboardSuggestionText}>{labelOf(card)}</Text>
      </Pressable>)}
    </View>}
    </ScrollView>
  </SafeAreaView><BottomBar active="keyboard" mode="child" onImagePress={onClose} onKeyboardPress={() => undefined} /></AppBackground>;
}

const p = StyleSheet.create({
  root: { flex: 1 },
  header: { backgroundColor: "#fccbdf", zIndex: 10, elevation: 10 },
  headerSafe: { backgroundColor: "#fccbdf" },
  board: { flex: 1, zIndex: 0 },
  controls: {
    height: 172,
    flexDirection: "row",
    justifyContent: "space-evenly",
    alignItems: "center",
    position: "relative",
  },
  control: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#fccbdf",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 4px 6px rgba(255,255,255,0.63)",
  },
  addControl: {
    backgroundColor: "#f7659c",
    boxShadow:
      "0px 4px 4px rgba(255,255,255,0.49) inset, 0px 4px 6px rgba(255,255,255,0.63)",
  },
  addControlOpen: {
    backgroundColor: "#fff",
    boxShadow: "0px 4px 4px rgba(255,255,255,0.49) inset, 0px 4px 6px #f7659c",
  },
  controlPressed: { transform: [{ scale: 0.96 }] },
  controlGlyph: {
    color: "#f55c97",
    fontFamily: "Nunito_800ExtraBold",
    fontSize: 78,
    lineHeight: 90,
  },
  plusGlyph: { color: "#fff", fontSize: 76 },
  plusGlyphOpen: { color: "#f55c97" },
  addMenu: {
    position: "absolute",
    zIndex: 4,
    left: 34,
    top: 139,
    width: 184,
    borderRadius: 12,
    backgroundColor: "#fff",
    shadowColor: "#e5538d",
    shadowOpacity: 0.32,
    shadowRadius: 5,
    elevation: 8,
  },
  menuItem: {
    height: 35,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f4c2d5",
  },
  menuText: {
    color: "#f55c97",
    fontFamily: "Nunito_800ExtraBold",
    fontSize: 15,
    flexShrink: 0,
  },
  hint: {
    height: 41,
    backgroundColor: "#f55c97",
    alignItems: "center",
    justifyContent: "center",
  },
  hintText: { color: "#fff", fontFamily: "Nunito_800ExtraBold", fontSize: 14 },
  filterRow: {
    height: 82,
    paddingHorizontal: 14,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  filter: {
    flex: 1,
    height: 56,
    borderRadius: 11,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#fccbdf",
    backgroundColor: "#fccbdf",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  filterActive: { borderWidth: 1.5, borderColor: "#fff" },
  filterImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
    position: "absolute",
  },
  filterOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(189,12,81,0.35)",
  },
  filterOverlayActive: { backgroundColor: "transparent" },
  gridViewport: { flex: 1, overflow: "hidden" },
  grid: {
    flexGrow: 1,
    paddingHorizontal: "4%",
    justifyContent: "flex-start",
  },
  gridRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  card: {
    aspectRatio: 1,
    borderRadius: 11,
    backgroundColor: "#fedea6",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#e5538d",
    shadowOpacity: 0.38,
    shadowRadius: 3,
    elevation: 3,
  },
  cardSelected: {
    borderColor: "#fff",
    borderWidth: 4,
    backgroundColor: "#ffe9bd",
  },
  symbol: { width: "74%", height: "70%", resizeMode: "contain" },
  symbolDense: { height: '54%' },
  word: {
    color: "#fff",
    fontFamily: "Nunito_800ExtraBold",
    fontSize: 14,
    width: '96%',
    textAlign: 'center',
    includeFontPadding: false,
    marginTop: -4,
    textShadowColor: "#f55c97",
    textShadowRadius: 3,
  },
  wordDense: { marginTop: 0, textAlignVertical: 'center' },
  deleteBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(76, 15, 43, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  deleteDialog: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    backgroundColor: '#fccbdf',
    padding: 24,
    alignItems: 'center',
  },
  deleteTitle: {
    color: '#dc2d72',
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 22,
    textAlign: 'center',
  },
  deleteMessage: {
    color: '#85344e',
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    textAlign: 'center',
    marginTop: 12,
  },
  deleteActions: { flexDirection: 'row', gap: 12, marginTop: 24 },
  deleteCancel: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: '#fff',
    paddingVertical: 12,
    alignItems: 'center',
  },
  deleteAccept: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: '#f7659c',
    paddingVertical: 12,
    alignItems: 'center',
  },
  deleteCancelText: { color: '#dc2d72', fontFamily: 'Nunito_800ExtraBold' },
  deleteAcceptText: { color: '#fff', fontFamily: 'Nunito_800ExtraBold' },
});

const m = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(76,15,43,.38)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
  },
  card: {
    width: "100%",
    maxWidth: 353,
    height: 581,
    borderRadius: 23,
    backgroundColor: "#fccbdf",
    overflow: "visible",
    position: "relative",
  },
  categoryCard: { height: 494 },
  categoryCardEdit: { height: 540 },
  cardTop: {
    height: 44,
    backgroundColor: "#fff",
    borderTopLeftRadius: 23,
    borderTopRightRadius: 23,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 20,
    paddingRight: 12,
  },
  modalTitle: {
    color: "#f7659c",
    fontFamily: "MochiBoomDemo",
    fontSize: 24,
    fontWeight: "400",
    lineHeight: 29,
  },
  close: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: {
    color: "#f7659c",
    fontFamily: "Nunito_800ExtraBold",
    fontSize: 42,
    lineHeight: 45,
  },
  photoPicker: {
    position: "absolute",
    top: 81,
    alignSelf: "center",
    width: 237,
    height: 183,
  },
  photoPreview: {
    position: "absolute",
    left: 40,
    top: 0,
    width: 157,
    height: 157,
    backgroundColor: "rgba(255,255,255,.58)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#c11056",
    shadowOpacity: 1,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 4,
    elevation: 4,
  },
  photoArrowLeft: {
    position: "absolute",
    left: 0,
    top: 56,
    width: 48,
    height: 57,
    alignItems: "center",
    justifyContent: "center",
  },
  photoArrowRight: {
    position: "absolute",
    right: 0,
    top: 56,
    width: 48,
    height: 57,
    alignItems: "center",
    justifyContent: "center",
  },
  choosePhoto: {
    position: "absolute",
    top: 166,
    left: 64,
    width: 108,
    height: 17,
    borderRadius: 6,
    backgroundColor: "#fedea6",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#c11056",
    shadowOpacity: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 2,
    elevation: 3,
  },
  choosePhotoText: {
    color: "#c98000",
    fontFamily: "Nunito_800ExtraBold",
    fontSize: 10,
    lineHeight: 11,
    letterSpacing: 0.5,
  },
  form: { paddingHorizontal: 52, paddingTop: 250, zIndex: 2, pointerEvents: 'box-none' },
  categoryForm: { paddingHorizontal: 52, paddingTop: 278, pointerEvents: 'box-none' },
  label: {
    color: "#f7659c",
    fontFamily: "Nunito_800ExtraBold",
    fontSize: 14,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  input: {
    height: 42,
    borderRadius: 15,
    backgroundColor: "#fee9f2",
    paddingHorizontal: 21,
    color: "#f7659c",
    fontFamily: "Nunito_400Regular",
    fontSize: 16,
    letterSpacing: 0.8,
    marginBottom: 21,
  },
  select: {
    height: 42,
    borderRadius: 15,
    backgroundColor: "#fee9f2",
    paddingHorizontal: 21,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectText: {
    color: "#f7659c",
    fontFamily: "Nunito_400Regular",
    fontSize: 16,
    letterSpacing: 0.8,
  },
  placeholder: { color: "#a1a4b2" },
  chevron: {
    color: "#f7659c",
    fontSize: 21,
    fontFamily: "Nunito_800ExtraBold",
  },
  categories: {
    position: "absolute",
    top: 429,
    left: 52,
    right: 52,
    zIndex: 4,
    backgroundColor: "#fff",
    borderRadius: 12,
    shadowColor: "#c11056",
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 7,
    overflow: "hidden",
  },
  category: {
    height: 34,
    paddingHorizontal: 18,
    justifyContent: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#fee9f2",
  },
  categoryText: {
    color: "#f7659c",
    fontFamily: "Nunito_800ExtraBold",
    fontSize: 14,
  },
  addButton: {
    position: "absolute",
    bottom: 37,
    alignSelf: "center",
    width: 207,
    height: 55,
    borderRadius: 378,
    backgroundColor: "#f7659c",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#fff",
    shadowOpacity: 0.5,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 4,
    elevation: 4,
  },
  addButtonDisabled: { opacity: 0.55 },
  deleteLink: { alignSelf: "center", height: 32, paddingHorizontal: 12, justifyContent: "center", marginTop: -8 },
  deleteLinkText: { color: "#c11056", fontFamily: "Nunito_800ExtraBold", fontSize: 14, textDecorationLine: "underline" },
  addText: {
    color: "#fff5f9",
    fontFamily: "MochiBoomDemo",
    fontSize: 24,
    fontWeight: "400",
    lineHeight: 29,
    textAlign: "center",
  },
});

const s = StyleSheet.create({
  safe: { flex: 1, padding: 20, paddingBottom: 16 },
  title: { color: "#fff", fontSize: 30, fontWeight: "800", marginTop: 15 },
  sentence: {
    backgroundColor: "#fff",
    minHeight: 102,
    borderRadius: 18,
    marginTop: 20,
    padding: 16,
    justifyContent: "space-between",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    backgroundColor: "#fccbdf",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipText: { color: "#a92c60", fontWeight: "700" },
  sentText: { fontSize: 17, color: "#713352" },
  clear: {
    textAlign: "right",
    color: "#dc2d72",
    fontWeight: "800",
    marginTop: 8,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: 24,
    rowGap: 14,
  },
  card: {
    aspectRatio: 0.92,
    borderRadius: 15,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  symbol: { width: 48, height: 48, resizeMode: "contain" },
  word: { fontSize: 13, color: "#dc2d72", fontWeight: "800", marginTop: 5 },
  childSafe: {
    flex: 1,
    paddingHorizontal: 15,
    paddingTop: 24,
    paddingBottom: 0,
  },
  childSentence: {
    height: "16%",
    backgroundColor: "#fff",
    borderRadius: 34,
    shadowColor: "#941449",
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 5,
    paddingHorizontal: 18,
    justifyContent: "center",
  },
  selectedScroll: { flex: 1, marginRight: 24 },
  selectedSymbols: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 3, paddingVertical: 8 },
  selectedChip: { alignItems: "center", maxWidth: 58 },
  selectedImage: { width: 53, height: 58, resizeMode: "contain" },
  selectedLabel: {
    color: "#f76ea2",
    fontSize: 11,
    fontWeight: "800",
    marginTop: -7,
  },
  send: {
    position: "absolute",
    right: 0,
    bottom: -11,
    width: 41,
    height: 41,
    borderRadius: 21,
    backgroundColor: "#f76ea2",
    borderColor: "#fff",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
    elevation: 6,
  },
  sendDisabled: { opacity: 0.45 },
  sendText: { fontSize: 27, color: "#fff", lineHeight: 30 },
  childIntro: { height: "21%", alignItems: "center", justifyContent: "center" },
  childLogo: { width: 76, height: 76, resizeMode: "contain" },
  childPrompt: {
    color: "#fff",
    fontFamily: "Nokie",
    fontSize: 36,
    fontWeight: "400",
    lineHeight: 48.6,
    textAlign: "center",
    marginTop: -2,
  },
  aiPanel: { height: "21%", gap: 3, justifyContent: "center" },
  aiRow: {
    height: 58,
    flexDirection: "row",
    justifyContent: "center",
    gap: 2,
  },
  aiCard: {
    backgroundColor: "#fedea6",
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  aiImage: { width: 31, height: 31, resizeMode: "contain" },
  aiText: { color: "#f76ea2", fontSize: 10, fontWeight: "800", textAlign: "center", lineHeight: 11 },
  filterRow: { height: "8%", flexDirection: "row", gap: 10, marginTop: "1%" },
  filter: {
    flex: 1,
    height: "100%",
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#fccbdf",
    backgroundColor: "#fccbdf",
    alignItems: "center",
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  filterActive: { borderWidth: 1.5, borderColor: "#fff" },
  filterImage: {
    position: "absolute",
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  filterOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(189,12,81,0.35)",
  },
  filterOverlayActive: { backgroundColor: "transparent" },
  keyboardSafe: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 0,
    backgroundColor: "#f7659c",
  },
  keyboardTopBand: { position: "absolute", top: 0, left: 0, right: 0, height: 106, backgroundColor: "#fccbdf" },
  keyboardScroll: { flex: 1 },
  keyboardContent: { paddingBottom: 18 },
  keyboardInputArea: { height: 120, overflow: "visible" },
  keyboardSentence: {
    height: 120,
    marginRight: 7,
    backgroundColor: "#fff",
    borderRadius: 34,
    shadowColor: "#c11056",
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 5,
    paddingHorizontal: 27,
    justifyContent: "center",
  },
  keyboardField: {
    maxHeight: 96,
    minHeight: 55,
    fontSize: 24,
    fontWeight: "800",
    color: "#f76ea2",
    paddingRight: 14,
    textAlignVertical: "top",
  },
  keyboardAiRows: { gap: 9, marginTop: 17 },
  keyboardAiRow: {
    height: 71,
    flexDirection: "row",
    justifyContent: "center",
    alignSelf: "center",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    backgroundColor: "#fedea6",
    borderRadius: 5,
    shadowColor: "#c11056",
    shadowOpacity: 0.35,
    shadowRadius: 2,
    elevation: 2,
  },
  keyboardAiCard: {
    alignItems: "center",
    justifyContent: "center",
  },
  keyboardAiImage: { width: 47, height: 47, resizeMode: "contain" },
  keyboardAiText: {
    color: "#f76ea2",
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
    lineHeight: 12,
  },
  keyboardSuggestionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    columnGap: 8,
    marginTop: 11,
    rowGap: 7,
  },
  keyboardSuggestionCard: {
    width: "22.75%",
    aspectRatio: 1,
    borderRadius: 11,
    backgroundColor: "#fff0e5",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#c11056",
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 2,
  },
  keyboardSuggestionImage: {
    width: "66%",
    height: "63%",
    resizeMode: "contain",
  },
  keyboardSuggestionText: {
    color: "#f76ea2",
    fontSize: 12,
    fontWeight: "800",
    marginTop: -2,
    textAlign: "center",
  },
  keyboardChosen: {
    color: "#fff",
    fontWeight: "800",
    textAlign: "center",
  },
  childGridViewport: { flex: 1, overflow: "hidden" },
  childGrid: {
    flexGrow: 1,
    justifyContent: "flex-start",
  },
  childGridRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  childCard: {
    borderRadius: 11,
    backgroundColor: "#fedea6",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#fff",
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  childSymbol: { width: "73%", height: "70%", resizeMode: "contain" },
  childSymbolDense: { height: '54%' },
  childWord: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
    width: '96%',
    textAlign: 'center',
    includeFontPadding: false,
    marginTop: -2,
    textShadowColor: "#f76ea2",
    textShadowRadius: 3,
  },
  childWordDense: { marginTop: 0, textAlignVertical: 'center' },
});
