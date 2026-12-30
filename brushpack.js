'use strict';
const BrushPack = (() => {
  const digest = 'de3c21a6080d0b76b283fed1ecb248e14e64e681df69c0f44b63be4f0d90a23e';
  const key = path => new URL('./local-brushes/' + path, location.href).href;
  const cache = window.caches ? caches.open('local-brushes-' + digest).catch(() => null) : Promise.resolve(null);
  let active = false;
  const local = cache.then(async store => {
    const result = store && await store.match(key('index'));
    if (!result) return null;
    const man = await result.json();
    active = true;
    return man;
  }).catch(() => null);
  // The bundled files match the manual pack byte for byte.
  const paths = [
    "brushes/abr/ATELIER_CHARCOALS.CHARCOAL_PENCIL.abr",
    "brushes/abr/ATELIER_CHARCOALS.CHARCOAL_PENCIL_VARIANT.abr",
    "brushes/abr/ATELIER_CHARCOALS.VINE_CHARCOAL_1.abr",
    "brushes/abr/ATELIER_CHARCOALS.VINE_CHARCOAL_2.abr",
    "brushes/abr/ATELIER_CHARCOALS.VINE_CHARCOAL_3.abr",
    "brushes/abr/ATELIER_CHARCOALS.VINE_CHARCOAL_4.abr",
    "brushes/abr/ATELIER_CHARCOALS.VINE_CHARCOAL_5.abr",
    "brushes/abr/BASIC.HARD_ROUND.abr",
    "brushes/abr/BASIC.HARD_ROUND_OPACITY.abr",
    "brushes/abr/BASIC.HARD_ROUND_SIZE_FLOW.abr",
    "brushes/abr/BASIC.HARD_ROUND_VARIABLE.abr",
    "brushes/abr/BASIC.SOFT_ROUND.abr",
    "brushes/abr/BASIC.SOFT_ROUND_OPACITY.abr",
    "brushes/abr/BASIC.SOFT_ROUND_SIZE_FLOW.abr",
    "brushes/abr/BASIC.SOFT_ROUND_VARIABLE.abr",
    "brushes/abr/COMICS.CROSS_HATCH.abr",
    "brushes/abr/COMICS.HALFTONE_1.abr",
    "brushes/abr/COMICS.HALFTONE_2.abr",
    "brushes/abr/COMICS.HALFTONE_3.abr",
    "brushes/abr/COMICS.HALFTONE_4.abr",
    "brushes/abr/COMICS.HALFTONE_4_BIG.abr",
    "brushes/abr/COMICS.HALFTONE_5.abr",
    "brushes/abr/COMICS.HALFTONE_LINE_LEFT.abr",
    "brushes/abr/COMICS.HALFTONE_LINE_RIGHT.abr",
    "brushes/abr/COMICS.KRACKLE.abr",
    "brushes/abr/COMICS.NEWSPRINT_INKER.abr",
    "brushes/abr/COMICS.SHARP_INKER.abr",
    "brushes/abr/COMICS.VINTAGE_INKS.abr",
    "brushes/abr/DRY_MEDIA.CONTE_CRAYON.abr",
    "brushes/abr/DRY_MEDIA.GRAPHITE.abr",
    "brushes/abr/DRY_MEDIA.GRAPHITE_STICK.abr",
    "brushes/abr/DRY_MEDIA.HARD_PASTEL.abr",
    "brushes/abr/DRY_MEDIA.PASTEL_SQUARE.abr",
    "brushes/abr/DRY_MEDIA.ROUGH_PENCIL.abr",
    "brushes/abr/DRY_MEDIA.SCRATCHY_PENCIL.abr",
    "brushes/abr/DRY_MEDIA.SOFT_CHALK.abr",
    "brushes/abr/DRY_MEDIA.SOFT_PASTEL.abr",
    "brushes/abr/ERASERS.BRUSH_TILT.abr",
    "brushes/abr/ERASERS.GRITTY_CIRCLE.abr",
    "brushes/abr/ERASERS.GRITTY_SQUARE.abr",
    "brushes/abr/ERASERS.HARD_ROUND_OPACITY.abr",
    "brushes/abr/ERASERS.HARD_ROUND_VARIABLE.abr",
    "brushes/abr/ERASERS.RECTANGLE_OPACITY.abr",
    "brushes/abr/ERASERS.RUBBER.abr",
    "brushes/abr/ERASERS.SOFT_ROUND_OPACITY.abr",
    "brushes/abr/ERASERS.SOFT_ROUND_VARIABLE.abr",
    "brushes/abr/ERASERS.SPONGE_ERASER.abr",
    "brushes/abr/FX.CLOUDS_SCATTERED.abr",
    "brushes/abr/FX.CLOUDS_SOFT.abr",
    "brushes/abr/FX.DUSTY.abr",
    "brushes/abr/FX.FOLIAGE_1.abr",
    "brushes/abr/FX.FOLIAGE_2.abr",
    "brushes/abr/FX.INK_SPAT.abr",
    "brushes/abr/FX.INK_SPREAD.abr",
    "brushes/abr/FX.INK_STAINS.abr",
    "brushes/abr/FX.LEAFY_LINE_1.abr",
    "brushes/abr/FX.LEAFY_LINE_2.abr",
    "brushes/abr/FX.NOISE_CONTROL.abr",
    "brushes/abr/FX.SMOKE_BILLOW.abr",
    "brushes/abr/FX.SMOKE_WISPY.abr",
    "brushes/abr/FX.SPATTER_1.abr",
    "brushes/abr/FX.SPATTER_2.abr",
    "brushes/abr/FX.SPATTER_MIXED.abr",
    "brushes/abr/FX.SPATTER_SPARSE.abr",
    "brushes/abr/FX.SPONGE.abr",
    "brushes/abr/FX.STARSCAPE.abr",
    "brushes/abr/INK.BELGIAN_COMICS.abr",
    "brushes/abr/INK.BLAKE_PEN.abr",
    "brushes/abr/INK.BLOTTY_INK.abr",
    "brushes/abr/INK.BRUSH_PEN.abr",
    "brushes/abr/INK.BRUSH_PEN_GRITTY.abr",
    "brushes/abr/INK.CLASSIC_COMICS_NIB.abr",
    "brushes/abr/INK.FOUNTAIN_PEN.abr",
    "brushes/abr/INK.GRUNGY_INKER.abr",
    "brushes/abr/INK.INK_ROLLER.abr",
    "brushes/abr/INK.NATURAL_INKER.abr",
    "brushes/abr/INK.SUMI.abr",
    "brushes/abr/INK.THICK_TO_THIN.abr",
    "brushes/abr/INK.WET_INK.abr",
    "brushes/abr/JAPAN.ACTION_LINES_SCATTER.abr",
    "brushes/abr/JAPAN.BROKEN_LINE.abr",
    "brushes/abr/JAPAN.BRUSH_PEN_J1.abr",
    "brushes/abr/JAPAN.BRUSH_PEN_J2.abr",
    "brushes/abr/JAPAN.BRUSH_PEN_J3.abr",
    "brushes/abr/JAPAN.BRUSH_PEN_JAPAN_VARIANT.abr",
    "brushes/abr/JAPAN.J_ACRYLIC.abr",
    "brushes/abr/JAPAN.J_CHALK_ROUGH.abr",
    "brushes/abr/JAPAN.J_CHALK_ROUND.abr",
    "brushes/abr/JAPAN.J_CLOUD.abr",
    "brushes/abr/JAPAN.J_CLOUD_2.abr",
    "brushes/abr/JAPAN.J_FINE_LINE.abr",
    "brushes/abr/JAPAN.J_NOISY.abr",
    "brushes/abr/JAPAN.J_ROUGH_BRUSH.abr",
    "brushes/abr/JAPAN.MECHANICAL_PENCIL_J.abr",
    "brushes/abr/JAPAN.MENSO.abr",
    "brushes/abr/JAPAN.MENSO_ROUGH.abr",
    "brushes/abr/JAPAN.MENSO_ROUGH_DARK.abr",
    "brushes/abr/JAPAN.MENSO_SOFT.abr",
    "brushes/abr/JAPAN.MENSO_SOFT_2.abr",
    "brushes/abr/JAPAN.SAKUYO_1.abr",
    "brushes/abr/JAPAN.SAKUYO_1_.abr",
    "brushes/abr/JAPAN.SAKUYO_2.abr",
    "brushes/abr/JAPAN.SAKUYO_VARIANT.abr",
    "brushes/abr/JAPAN.SAYUKO_4.abr",
    "brushes/abr/JAPAN.SAYUKO_DARK.abr",
    "brushes/abr/JAPAN.SUYUKO_DARK_TILT.abr",
    "brushes/abr/JAPAN.S_OIL.abr",
    "brushes/abr/JAPAN.S_OIL_2.abr",
    "brushes/abr/JAPAN.S_OIL_3.abr",
    "brushes/abr/LETTERING.BRUSH.abr",
    "brushes/abr/LETTERING.CHUNK.abr",
    "brushes/abr/LETTERING.COMICS_LETTERER.abr",
    "brushes/abr/LETTERING.FIXED_VARIABLE.abr",
    "brushes/abr/LETTERING.GRITTY.abr",
    "brushes/abr/LETTERING.LETTER_RAKE.abr",
    "brushes/abr/LETTERING.POINT_PEN_2.abr",
    "brushes/abr/LETTERING.SMALL_CHISEL.abr",
    "brushes/abr/MIXER_BRUSHES.BIG_CHUNKY_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.BLOCKY_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.BRUSHY_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.DETAILER_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.FLAT_BRUSH_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.MONET_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.PASTEL_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.PASTEL_SQUARE_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.RAKE_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.SANDY_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.SOFTY_MIXER.abr",
    "brushes/abr/MIXER_BRUSHES.SQUARE_MIXER.abr",
    "brushes/abr/PAINTING.BLAIR.abr",
    "brushes/abr/PAINTING.BLOCK_STAIN.abr",
    "brushes/abr/PAINTING.BRISTLE_SCRAPE.abr",
    "brushes/abr/PAINTING.CANVAS_BRUSH.abr",
    "brushes/abr/PAINTING.CANVAS_BRUSH_FLAT.abr",
    "brushes/abr/PAINTING.CANVAS_DETAIL.abr",
    "brushes/abr/PAINTING.CEZANNE_1.abr",
    "brushes/abr/PAINTING.CEZANNE_2.abr",
    "brushes/abr/PAINTING.CHUNKY_BRUSH.abr",
    "brushes/abr/PAINTING.COLOR_FILL.abr",
    "brushes/abr/PAINTING.DABBY.abr",
    "brushes/abr/PAINTING.FLAT_DRY.abr",
    "brushes/abr/PAINTING.GOGO_BRUSH.abr",
    "brushes/abr/PAINTING.IMPRESSIONIST.abr",
    "brushes/abr/PAINTING.MESSY_SQUARE.abr",
    "brushes/abr/PAINTING.NATURAL_BRUSH_1.abr",
    "brushes/abr/PAINTING.NATURAL_BRUSH_2.abr",
    "brushes/abr/PAINTING.OLD_BRISTLES.abr",
    "brushes/abr/PAINTING.RUFFIN_BRUSH.abr",
    "brushes/abr/PAINTING.SCRATCHY_BRISTLES.abr",
    "brushes/abr/PAINTING.SEURAT.abr",
    "brushes/abr/PAINTING.SOFT_ACRYLIC.abr",
    "brushes/abr/PAINTING.WET_BRISTLE.abr",
    "brushes/abr/PAINTING.WET_BRUSH_1.abr",
    "brushes/abr/PAINTING.WET_BRUSH_2.abr",
    "brushes/abr/RAKES.BIG_RAKE.abr",
    "brushes/abr/RAKES.RAKE_GAPS.abr",
    "brushes/abr/RAKES.RAKE_GRIT.abr",
    "brushes/abr/RAKES.RAKE_PRESSURE.abr",
    "brushes/abr/RAKES.RAKE_SHORT.abr",
    "brushes/abr/RAKES.RAKE_TEXTURED.abr",
    "brushes/abr/RAKES.RAKE_TILT.abr",
    "brushes/abr/SKETCHING.COAL_PENCIL.abr",
    "brushes/abr/SKETCHING.FINE_GRAIN.abr",
    "brushes/abr/SKETCHING.GRAPHITE_FLOW.abr",
    "brushes/abr/SKETCHING.GRAPHITE_SOFT.abr",
    "brushes/abr/SKETCHING.GRAPHITE_SOFT_2.abr",
    "brushes/abr/SKETCHING.NEW_VINE.abr",
    "brushes/abr/SKETCHING.PENCIL_SOFT_CANVAS.abr",
    "brushes/abr/SKETCHING.SMOOTHY.abr",
    "brushes/abr/SKETCHING.TOOTHY_PENCIL.abr",
    "brushes/dcx/MULTICOLOR.CHEESY.zip",
    "brushes/dcx/MULTICOLOR.GOLDEN_CORD.zip",
    "brushes/dcx/MULTICOLOR.IVY.zip",
    "brushes/dcx/MULTICOLOR.LEAFY_VINE.zip",
    "brushes/dcx/MULTICOLOR.MAPLE_LEAF.zip",
    "brushes/dcx/MULTICOLOR.RAINBOW_ROW.zip",
    "brushes/dcx/MULTICOLOR.RAINBOW_SEURAT.zip",
    "brushes/dcx/MULTICOLOR.RAINBOW_STRING.zip",
    "brushes/dcx/MULTICOLOR.RAINBOW_TWIST.zip",
    "brushes/dcx/MULTICOLOR.ROUND_CHAIN.zip",
    "brushes/dcx/MULTICOLOR.SHIMMER_CORD.zip",
    "brushes/dcx/MULTICOLOR.SPIKED.zip",
    "brushes/dcx/MULTICOLOR.SQUIGGLE.zip",
    "brushes/dcx/MULTICOLOR.STAR_SCATTER.zip",
    "brushes/dcx/MULTICOLOR.TREE_BARK.zip",
    "brushes/dcx/MULTICOLOR.TUBULAR.zip"
];
  const images = new Set([
    "oil/mat-iris-canvas-1.png",
    "oil/oil_blocky.png",
    "oil/oil_detail.png",
    "oil/oil_filbert.png",
    "oil/oil_flat.png",
    "oil/oil_glaze.png",
    "oil/oil_round.png",
    "oil/oil_slab.png",
    "paper/canvas_disp_fabric.png",
    "paper/canvas_fiber0.png",
    "paper/canvas_fiber1.png",
    "paper/canvas_fiber2.png",
    "paper/canvas_paper0.png",
    "paper/canvas_paper0_fiber012.png",
    "paper/canvas_paper1.png",
    "paper/canvas_paper1_fiber012.png",
    "paper/canvas_paper2.png",
    "paper/canvas_paper2_fiber012.png",
    "paper/canvas_paper3.png",
    "paper/fiber.png",
    "paper/mat-iris-canvas-1.png",
    "paper/mat_gem_1.png",
    "paper/mat_gem_2.png",
    "paper/mat_gem_3.png",
    "paper/mat_gem_4.png",
    "paper/mat_gem_5.png",
    "paper/mat_gem_seamless.png",
    "paper/watercolor_texture_264dpi_512x512.png",
    "prev/oil-chunky.png",
    "prev/oil-detail.png",
    "prev/oil-filbert.png",
    "prev/oil-flat.png",
    "prev/oil-glaze.png",
    "prev/oil-round.png",
    "prev/oil-short.png",
    "prev/rib-markerBrush.png",
    "prev/rib-markerChisel.png",
    "prev/rib-pen.png",
    "prev/rib-pencil.png",
    "prev/wc-basic.png",
    "prev/wc-flat.png",
    "prev/wc-round.png",
    "prev/wc-soft.png",
    "prev/wc-splatter.png",
    "sketch/marker_4.png",
    "sketch/pencil_s2-50_30b.png",
    "stamp/ROUND_DETAIL.png",
    "stamp/WASH_FLAT.png",
    "stamp/WASH_SOFT.png",
    "stamp/WET_SPLATTER.png",
    "stamp/bristles_1.png",
    "stamp/bristles_2.png",
    "stamp/bristles_3.png",
    "stamp/bristles_4.png",
    "stamp/bristles_5.png",
    "stamp/bristles_multi_1.png",
    "stamp/mat_03.png",
    "stamp/mat_20.png",
    "stamp/mat_stamp_1.png",
    "stamp/mat_stamp_2.png",
    "stamp/oil_blocky.png",
    "stamp/oil_detail.png",
    "stamp/oil_filbert.png",
    "stamp/oil_flat.png",
    "stamp/oil_glaze.png",
    "stamp/oil_round.png",
    "stamp/oil_slab.png",
    "stamp/pencilStamp.png",
    "stamp/test_bristles.png",
    "stamp/test_bristles_2.png",
    "stamp/test_bristles_3.png"
]);
  const ready = local.then(man => {
    active = true;
    return man || { classic: true, version: digest, files: paths.map(path => ({
      path, settings: { id: 'fr:' + path.split('/').pop().replace(/\.(abr|zip)$/, '') }
    })) };
  });
  async function install(file) {
    const store = await cache;
    if (!store) throw new Error('기기 저장소를 사용할 수 없어요');
    if (file.size !== 132632184) throw new Error('Classic 브러시 파일 크기가 다릅니다');
    const data = await file.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== digest)
      throw new Error('Classic 브러시 파일을 확인하세요');
    const zip = await ArtFile._test.unzip(data);
    const files = [];
    for (const path of zip.names) {
      const png = path.endsWith('.png');
      const type = png ? 'image/png' : 'application/octet-stream';
      await store.put(key(path), new Response(await zip.get(path), { headers: { 'Content-Type': type } }));
      if (/\.(abr|zip)$/.test(path)) {
        const id = 'fr:' + path.split('/').pop().replace(/\.(abr|zip)$/, '');
        files.push({ path, settings: { id } });
      }
    }
    files.sort((a,b) => Number(a.path.endsWith('.zip')) - Number(b.path.endsWith('.zip')) || (a.path < b.path ? -1 : 1));
    if (files.length !== 186) throw new Error('브러시 목록 오류');
    await store.put(key('index'), new Response(JSON.stringify({ classic: true, version: digest, files })));
  }
  async function bytes(path) {
    if (await local) {
      const saved = await (await cache).match(key(path));
      if (saved) return saved.arrayBuffer();
    }
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await fetch('assets/classic/' + path);
        if (!r.ok) throw new Error(path + ' HTTP ' + r.status);
        return await r.arrayBuffer();
      } catch (err) {
        if (attempt >= 2) throw err;
        await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
      }
    }
  }
  async function read(url) {
    if (await local) {
      const r = await (await cache).match(key(url.replace(/^assets\/studio\//, '')));
      if (r) return r;
    }
    const path = url.replace(/^assets\/studio\//, '');
    return fetch(images.has(path) ? 'assets/classic/' + path : url);
  }
  async function image(img, url) {
    if (!await ready) { img.src = url; return; }
    try {
      const src = URL.createObjectURL(await (await read(url)).blob());
      const release = () => URL.revokeObjectURL(src);
      img.addEventListener('load', release, { once: true });
      img.addEventListener('error', release, { once: true });
      img.src = src;
    } catch { img.src = url; }
  }
  // Same file the engines get from image(), as raw bytes.
  const asset = async url => await ready ? read(url) : fetch(url);
  return { ready, install, read, bytes, image, asset, get active() { return active; } };
})();
