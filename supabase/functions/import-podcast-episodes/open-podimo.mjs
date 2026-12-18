// Existing episode owners at rollout (2026-12-18), including archived shows
// without a scheduled adapter. Never reassign these IDs through discovery.
export const existingPodimoOwners = new Map([
  ["112 for knuste hjerter", "acb176b6-9a09-475e-9bab-52432506f02b"],
  ["skyggekvinder sæson 1", "18ec4936-4b34-42d1-afbf-38fb0d906a33"],
  ["opskriften pa kærlighed", "1db88ab4-f0b1-4da4-b070-ac22439dab0e"],
  ["de største politiske skandaler", "dffe9767-9cc1-462f-8eb8-a4b4faf2b8f7"],
  ["grebet af gvfb", "54f85576-6b0e-4da9-b56a-b1298272ed2b"],
  ["saftigt", "b5427220-8116-43e3-8833-fe927a77acf1"],
  ["smat brændbart", "0db490b8-907e-4f35-bd48-60eae9f8805b"],
  ["single igen sæson 3", "ceaff2c7-a4e9-46f6-a8f0-ddd103eebbc9"],
  ["q og co", "1aba8d20-8fbd-4606-aed0-1329f597cf32"],
  ["politik for viderekomne med søs og huxi", "3520dd9b-1787-4183-b091-aaa5ebd74a5b"],
  ["bag om bachelorette sæson 2", "9ae1b409-2ab2-440c-9ed4-933eba101d54"],
  ["lundin pa livstid", "f5820575-e1ab-4f1f-bacf-ff28e8d826cd"],
  ["banderelateret", "075c140c-4c5c-4ccb-8120-8ac47ce0acea"],
  ["lang levetid podcast", "f4ac53b6-2903-4397-aee3-4092d83af25f"],
  ["diddy no way out", "f26fcc8a-b4ef-431e-b87f-1ad500000043"],
  ["se og hor lige her", "447e8b97-c168-4016-8e0d-70cfa0bc4e32"],
  ["historien om alt", "138a7a8f-7248-4801-83b5-7b499ffc7241"],
  ["dato", "28b865bb-ae5e-41f1-ac8a-adde57645c08"],
  ["mads og a holdet", "e10dd992-f16a-4735-a5e1-3b062881029d"],
  ["har du hørt", "61f4484d-f2d7-4fa3-b7c7-892d78fc5bff"],
  ["swipe match date", "b66120f6-0d9d-4b3d-bd72-d58dd44bbc9c"],
  ["det ku i godt ha sagt", "d0d366af-6672-43d9-b238-fb498e418477"],
  ["det naeste kapitel hassan preisler radio24syv", "0b81f411-52a7-4e39-a5bd-a87abe233cc7"],
  ["bearnaise er dyrenes konge radio24syv", "dcd8b43e-236a-4e76-a769-99a53edef1c2"],
  ["romerriget knud romer radio24syv", "3d91ea31-6e88-469a-a9d3-e809d0c5de28"],
  ["24syv dokumentar radio24syv", "9442f838-c9c4-4449-b9e5-e6a4258ed869"],
  ["her gar det godt", "c6ec0b3e-c71b-470c-ac39-f5fda8fee203"],
  ["mord i nord", "b4dc69c5-c802-428b-8467-9cc5b2ecf901"],
  ["uopklaret", "9c142f29-46d1-473d-b9b5-573adb99db7b"],
  ["elastico", "80d18496-408b-4242-a731-f141b5474da6"],
  ["vanvittig verdenshistorie med venner", "34cdc920-5796-4335-9e3f-834b6a59d215"],
  ["ludomania", "e74bce51-1150-49dc-8400-60df328bec6b"],
  ["mandsholdseffekten", "c6a15bad-d95b-4122-8939-c4a30e5440fa"],
  ["den man tugter", "0f251684-5cca-43a0-bc0e-1e044adeaa3b"],
  ["kvinde kend din historie", "ce90b6d1-c332-4ab6-9e1e-8e1caf828bbb"],
  ["alanya cowboys", "0a7e47c2-7fe2-4210-a5e1-b9e7b6386ba4"],
  ["sidste nedtælling", "cf50f8b4-eb76-4eec-a355-b4e99e4e30bf"],
  ["udenrigsministrene podimo seidelin kingo", "8e005298-2fdc-45a9-b469-491049b28d38"],
  ["112 for parforhold", "556dfd00-ae31-49b0-a346-0bf66eb9b0e3"],
  ["styr på historien", "3717c2b0-c85f-43bb-8a28-a992018f14de"],
  ["gangster", "e340d4b5-6e16-488b-961e-3624a058c077"],
  ["mysteriet om", "2719fb21-ae6c-42b4-a791-6ea8d041daa6"],
  ["det var li godt satens", "5181b26c-300c-4397-bcdd-d69835a8d089"],
  ["joachim stender og hans mekaniker bo", "a86a3736-6822-4bba-a312-4fe641030026"],
  ["historien om marius høiby", "38403a62-3b5b-40da-8e9a-1676ac89694a"],
]);

const normalized = value => String(value ?? "").normalize("NFC").trim().toLowerCase();
const author = value => normalized(value).replace(/\s+og\s+/gu, " & ");

export function matchesPodimoShow(row, showId, show) {
  return show?.id === showId && Boolean(normalized(show.title)) &&
    normalized(show.title) === normalized(row.Titel) && Boolean(author(show.authorName)) &&
    [row.Udgiver, row.Vært].some(value => author(value) === author(show.authorName));
}
