export type Games = Game[];

export interface Game {
	id: string;
	name: string;
	slug: string;
	cover: string;
	isOriginal: boolean;
	videos: Videos;
	mobileFriendly: boolean;
	androidFriendly: boolean;
	iosFriendly: boolean;
	status: string;
	gameThumbLabels: string[];
	categoryName: string;
	releaseYear?: number;
	totalLikes: number;
	totalVotes: number;
	totalPlays: number;
	hasIap: boolean;
	userProgressionSaveMessage: string;
	multiplayerOptions?: MultiplayerOptions;
	activeArtworkExperiment?: ActiveArtworkExperiment;
}

export interface Videos {
	sizes: Size[];
	original?: string;
	blurredVideo?: BlurredVideo;
	portraitSizes: PortraitSize[];
	portraitOriginal?: string;
}

export interface Size {
	width: number;
	height: number;
	location: string;
}

export interface BlurredVideo {
	width: number;
	height: number;
	location: string;
}

export interface PortraitSize {
	width: number;
	height: number;
	location: string;
}

export interface MultiplayerOptions {
	maxLobbySize?: number;
	minLobbySize?: number;
	isMultiplayer?: boolean;
	hasModeratedChat?: boolean;
	supportsInstantJoin?: boolean;
	supportsPrivateLobby?: boolean;
	instantJoinLaunchesInPrivateLobby?: boolean;
}

export interface ActiveArtworkExperiment {
	type: string;
	video: Video;
	covers: Covers;
	activeFrom: string;
	activeUntil?: string;
	variantArtworkId: string;
	baselineArtworkId: string;
	artworkExperimentId: string;
}

export interface Video {
	sizes: Size[];
	original: string;
	blurredVideo?: BlurredVideo;
	portraitSizes: PortraitSize[];
	portraitOriginal: string;
}

export interface Covers {
	"1x1": string;
	"2x3": string;
	"16x9": string;
}

export interface GamesResponse {
	games: {
		items: Games;
		pagination: { page: number; size: number };
		total: number;
	};
}

const PAGINATION_SIZE = 100; // 100 is the max

const fetchPage = async (page: number) => {
	const response = await fetch(
		`https://api.crazygames.com/v4/en_US/games?paginationPage=${page}&paginationSize=${PAGINATION_SIZE}&sorting=new&device=desktop`,
		{
			headers: {
				accept: "*/*",
				"accept-language": "en-US,en;q=0.9",
				"cache-control": "no-cache",
				pragma: "no-cache",
			},
			referrer: "https://www.crazygames.com/",
			method: "GET",
			mode: "cors",
			credentials: "omit",
		},
	);

	if (!response.ok) {
		throw new Error(`Page ${page} failed: HTTP ${response.status}`);
	}

	return response.json() as Promise<GamesResponse>;
};

const initial = await fetchPage(1);

const games = [...initial.games.items];

const totalPages = Math.ceil(initial.games.total / PAGINATION_SIZE);

const promises = [];

for (let page = 2; page <= totalPages; page++) {
	promises.push(fetchPage(page));
}

const results = await Promise.all(promises);

for (const result of results) {
	games.push(...result.games.items);
}

console.log(games);
