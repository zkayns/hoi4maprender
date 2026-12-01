let stateCount=0;
let provinceOwnershipMap=new Map();
let stateOwnershipMap=new Map();
let provinceColorMap=new Map();
let countryLocMap=new Map();
let countryColorsMap=new Map();
let mapWidth=0;
let mapHeight=0;
let mapCanvas=document.getElementById("mapCanvas");
let mapCtx=mapCanvas.getContext("2d");
mapCtx.imageSmoothingEnabled=false;
let directorySelect=document.getElementById("directorySelect");
let rootDir;
directorySelect.addEventListener("click", async(e)=>{
    rootDir=await showDirectoryPicker();
    await loadStates();
    await loadCountryLoc();
    await loadColorsTxt();
    await loadCommonColors();
    await loadProvincesImg();
    await loadDefinitions();
    drawMapCanvas();
});
async function loadProvincesImg() {
    console.log("Loading provinces.bmp");
    let handle=await traverse(rootDir, "map/provinces.bmp");
    let file=await handle.getFile();
    let buffer=await file.arrayBuffer();
    let array=new Uint8Array(buffer);
    let view=new DataView(buffer);
    mapWidth=view.getInt32(18, true);
    mapHeight=view.getInt32(22, true);
    provincesBitmap=_.chunk(_.chunk(array.slice(54).toReversed(), mapWidth*3).map((i)=>i.toReversed()).flat(1), 3).map((i)=>i.toReversed());
    console.log("Finished loading provinces.bmp");
};
async function loadStates() {
    console.log("Loading states");
    let handle=await traverse(rootDir, "history/states");
    stateCount=0;
    provinceOwnershipMap=new Map();
    stateOwnershipMap=new Map();
    let parser=await jomini.Jomini.initialize();
    for await (const [filename, h] of handle.entries()) {
        let file=await h.getFile();
        let array=new Uint8Array(await file.arrayBuffer());
        let state=parser.parseText(array).state;
        if (!state) continue;
        if (state.provinces) state.provinces.forEach((p)=>provinceOwnershipMap.set(String(p), String(state.id)));
        if (state.history.owner) stateOwnershipMap.set(String(state.id), state.history.owner);
        stateCount++;
    };
    console.log("Finished loading states");
};
async function loadCountryLoc() {
    console.log("Loading country localisation");
    let handle=await traverse(rootDir, "localisation/english/countries_l_english.yml");
    countryLocMap=new Map();
    let file=await handle.getFile();
    let text=await file.text();
    let loc=YAML.eval(text)["l_english"];
    _.toPairs(loc).forEach((i)=>{
        if (i[0].length==7&&i[0].slice(-4)=="_DEF") countryLocMap.set(i[0].slice(0, 3), i[1]);
    });
    console.log("Finished loading country localisation");
};
async function loadColorsTxt() {
    console.log("Loading colors.txt");
    let handle=await traverse(rootDir, "common/countries/colors.txt");
    countryColorsMap=new Map();
    let file=await handle.getFile();
    let array=new Uint8Array(await file.arrayBuffer());
    let parser=await jomini.Jomini.initialize();
    _.toPairs(parser.parseText(array)).forEach((i)=>countryColorsMap.set(i[0], i[1].color));
    console.log("Finished loading colors.txt");
};
async function loadCommonColors() {
    console.log("Loading common colors");
    let handle=await traverse(rootDir, "common/country_tags");
    let parser=await jomini.Jomini.initialize();
    for await (const [filename, h] of handle.entries()) {
        let file=await h.getFile();
        let text=await file.text();
        for (let i of text.split("\n")) {
            let s=i.slice(0, i.indexOf("#")==-1?Infinity:i.indexOf("#")).split(/\s*=\s*/g);
            if (s.length!=2||s[0]?.length!=3) continue;
            let f=s[1].slice(s[1].indexOf("\"")+1, s[1].lastIndexOf("\""));
            if (!countryColorsMap.has(s[0])) {
                let tagHandle=await traverse(rootDir, `common/${f}`);
                let tagFile=await tagHandle.getFile();
                let tagData=new Uint8Array(await tagFile.arrayBuffer());
                countryColorsMap.set(s[0], parser.parseText(tagData)?.color||{rgb: [0, 0, 0]});
            };
        };
    };
    console.log("Finished loading common colors");
};
async function loadDefinitions() {
    console.log("Loading definition.csv");
    let handle=await traverse(rootDir, "map/definition.csv");
    provinceColorMap=new Map();
    let file=await handle.getFile();
    let text=await file.text();
    for (let i of text.split("\n").map((i)=>i.split(";"))) provinceColorMap.set(`${i[1]};${i[2]};${i[3]}`, i[0]);
    console.log("Finished loading definition.csv");
};
async function traverse(root, path) {
    let p=path.split("/");
    let c=root;
    for (let i in p) {
        if (!p[i].includes(".")) c=await c.getDirectoryHandle(p[i]);
        else {
            c=await c.getFileHandle(p[i]);
            break;
        };
    };
    return c;
};
function drawMapCanvas() {
    console.log("Drawing map canvas");
    let s=performance.now();
    mapCanvas.width=mapWidth;
    mapCanvas.height=mapHeight;
    mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);
    let newPixels=new Array();
    let last="[0, 0, 0]";
    for (let p of provincesBitmap) {
        if (newPixels.length&&JSON.stringify(p)==last) {
            newPixels.push(...newPixels.slice(-4));
            continue;
        };
        let c=countryColorsMap.get(stateOwnershipMap.get(provinceOwnershipMap.get(provinceColorMap.get(p.join(";")))));
        if (!c) newPixels.push(0, 0, 0, 255);
        else {
            if ("HSV" in c) c=chroma.hsv(c.HSV).rgb();
            else if ("hsv" in c) c=chroma.hsv(c.hsv).rgb();
            else if ("rgb" in c) c=c.rgb;
            newPixels.push(...c, 0xff);
        };
        last=JSON.stringify(p);
    };
    mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);
    mapCtx.putImageData(new ImageData(new Uint8ClampedArray(newPixels), mapCanvas.width, mapCanvas.height), 0, 0);
    console.log(`Finished drawing map canvas in ${performance.now()-s}`);
};
