// Drop-in replacement for src/original-icons.js in the generated sequel build.
// Every mapped icon is an original texture exported from the sequel Unity player.
// Styles live in sequel-ui.css, loaded after the foundation styles.
export const SEQUEL_ICON_TEXTURES=Object.freeze({
  pointer:'mode1arrow',food:'btn_feed',net:'btn_catch',shop:'btn_shop',
  chest:'btn_chest',gift:'btn_gift',fullscreen:'fullscreen',camera:'camera_icon',
  settings:'Icon_GearWheels',clean:'mode4sponge',trophy:'cup1',
  wheel:'dice_icon',updates:'round_list',help:'button_info_blue',admin:'adm',
  bank:'price_coins',star:'xpstar_icon',close:'Icon_PictoIcon_Close01',
  move:'btn_bring',rotate_l:'btn_ccw',rotate_r:'btn_cw',
  scale_up:'btn_fishmax',scale_dn:'btn_fishmin',pill:'btn_pill',
  coins:'price_coins',diamond:'price_diamond'
});
export const ORIGINAL_ICONS=new Set(Object.keys(SEQUEL_ICON_TEXTURES));
export function originalIcon(name){
  if(!ORIGINAL_ICONS.has(name))return '';
  return `<span class="og-icon aq2-icon aq2-${name}" aria-hidden="true"></span>`;
}
