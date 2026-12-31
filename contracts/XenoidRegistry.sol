// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";

/// @title .xeno names: registry, profiles and fixed-price market in one ERC-721.
/// @notice The contract's balance is only ever protocol fees; sellers are paid within the sale.
contract XenoidRegistry is ERC721Enumerable, Ownable, ReentrancyGuard {
    struct Name {
        string label;
        uint64 expires;
        uint256 price; // 0 = not for sale
        string bio;
        string link;
    }

    struct View {
        uint256 id;
        address owner;
        string label;
        uint64 expires;
        uint256 price;
        string bio;
        string link;
    }

    uint256 public constant GRACE = 30 days;
    uint256 public constant MARKET_FEE_BPS = 250;

    /// @notice Yearly price in wei for 3, 4, 5 and 6+ character names.
    uint256[4] public yearlyPrice;
    uint256 public salesCount;
    uint256 public salesVolume;

    mapping(uint256 => Name) private _names;
    mapping(address => uint256) private _primary;

    event Registered(uint256 indexed id, address indexed owner, string label, uint64 expires);
    event Renewed(uint256 indexed id, uint64 expires);
    event Listed(uint256 indexed id, uint256 price);
    event Sold(uint256 indexed id, address indexed from, address indexed to, uint256 price);
    event ProfileChanged(uint256 indexed id);
    event PrimaryChanged(address indexed account, uint256 id);

    error InvalidLabel();
    error InvalidYears();
    error Unavailable();
    error WrongPayment();
    error NotNameOwner();
    error NotForSale();
    error Expired();
    error TextTooLong();
    error PaymentFailed();

    constructor(uint256[4] memory prices) ERC721("XENOID Names", "XENO") Ownable(msg.sender) {
        yearlyPrice = prices;
    }

    modifier onlyNameOwner(uint256 id) {
        if (_ownerOf(id) != msg.sender) revert NotNameOwner();
        _;
    }

    // ---- registration ----

    function idOf(string memory label) public pure returns (uint256) {
        return uint256(keccak256(bytes(label)));
    }

    function valid(string memory label) public pure returns (bool) {
        bytes memory b = bytes(label);
        if (b.length < 3 || b.length > 32) return false;
        if (b[0] == "-" || b[b.length - 1] == "-") return false;
        for (uint256 i; i < b.length; ++i) {
            bytes1 c = b[i];
            if (!((c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c == "-")) return false;
        }
        return true;
    }

    function available(string memory label) public view returns (bool) {
        if (!valid(label)) return false;
        uint256 id = idOf(label);
        return _ownerOf(id) == address(0) || block.timestamp > _names[id].expires + GRACE;
    }

    function quote(string memory label, uint256 numYears) public view returns (uint256) {
        if (!valid(label)) revert InvalidLabel();
        if (numYears == 0 || numYears > 10) revert InvalidYears();
        uint256 tier = bytes(label).length - 3;
        return yearlyPrice[tier > 3 ? 3 : tier] * numYears;
    }

    function register(string calldata label, uint256 numYears, bool makePrimary) external payable nonReentrant {
        if (msg.value != quote(label, numYears)) revert WrongPayment();
        if (!available(label)) revert Unavailable();
        uint256 id = idOf(label);
        if (_ownerOf(id) != address(0)) _burn(id);
        uint64 expires = uint64(block.timestamp + numYears * 365 days);
        _names[id].label = label;
        _names[id].expires = expires;
        _mint(msg.sender, id);
        if (makePrimary) _setPrimary(id);
        emit Registered(id, msg.sender, label, expires);
    }

    /// @notice Anyone may pay to extend a name, up to the end of its grace period.
    function renew(uint256 id, uint256 numYears) external payable {
        _requireOwned(id);
        Name storage n = _names[id];
        if (block.timestamp > n.expires + GRACE) revert Expired();
        if (msg.value != quote(n.label, numYears)) revert WrongPayment();
        n.expires += uint64(numYears * 365 days);
        emit Renewed(id, n.expires);
    }

    // ---- identity ----

    function setProfile(uint256 id, string calldata bio, string calldata link) external onlyNameOwner(id) {
        if (bytes(bio).length > 280 || bytes(link).length > 120) revert TextTooLong();
        _names[id].bio = bio;
        _names[id].link = link;
        emit ProfileChanged(id);
    }

    function setPrimary(uint256 id) external onlyNameOwner(id) {
        _setPrimary(id);
    }

    function _setPrimary(uint256 id) private {
        _primary[msg.sender] = id;
        emit PrimaryChanged(msg.sender, id);
    }

    /// @notice Name to address. Zero when unregistered or expired.
    function resolve(string calldata label) external view returns (address) {
        uint256 id = idOf(label);
        return block.timestamp > _names[id].expires ? address(0) : _ownerOf(id);
    }

    /// @notice Address to primary label. Empty when unset or expired.
    function primaryOf(address account) external view returns (string memory) {
        uint256 id = _primary[account];
        if (id == 0 || block.timestamp > _names[id].expires) return "";
        return _names[id].label;
    }

    // ---- market ----

    /// @param price Asking price in wei; 0 takes the name off the market.
    function list(uint256 id, uint256 price) external onlyNameOwner(id) {
        _names[id].price = price;
        emit Listed(id, price);
    }

    /// @dev Exact payment means a price raised mid-flight reverts instead of overcharging.
    function buy(uint256 id) external payable nonReentrant {
        address seller = _requireOwned(id);
        uint256 price = _names[id].price;
        if (price == 0) revert NotForSale();
        if (block.timestamp > _names[id].expires) revert Expired();
        if (msg.value != price) revert WrongPayment();
        salesCount += 1;
        salesVolume += price;
        _transfer(seller, msg.sender, id);
        emit Sold(id, seller, msg.sender, price);
        _pay(seller, price - (price * MARKET_FEE_BPS) / 10_000);
    }

    // ---- reads for the app ----

    function nameById(uint256 id) public view returns (View memory) {
        Name storage n = _names[id];
        return View(id, _ownerOf(id), n.label, n.expires, n.price, n.bio, n.link);
    }

    function page(uint256 offset, uint256 limit) external view returns (View[] memory out) {
        uint256 total = totalSupply();
        uint256 end = offset >= total ? offset : (limit > total - offset ? total : offset + limit);
        out = new View[](end - offset);
        for (uint256 i = offset; i < end; ++i) out[i - offset] = nameById(tokenByIndex(i));
    }

    function namesOf(address account) external view returns (View[] memory out) {
        out = new View[](balanceOf(account));
        for (uint256 i; i < out.length; ++i) out[i] = nameById(tokenOfOwnerByIndex(account, i));
    }

    function tokenURI(uint256 id) public view override returns (string memory) {
        _requireOwned(id);
        string memory full = string.concat(_names[id].label, ".xeno");
        string memory svg = string.concat(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path fill="#d9dfe0" d="M0 0h640v640H0z"/>',
            '<g transform="translate(40 40) scale(2)"><path fill="#15181b" d="M6 8h16l10 14-8 11zM58 56H42L32 42l8-11z"/>',
            '<path fill="#f0441c" d="M58 8H45L6 56h13z"/></g>',
            '<text x="40" y="580"',
            bytes(full).length > 17 ? ' textLength="560" lengthAdjust="spacingAndGlyphs"' : "",
            ' font-family="monospace" font-size="52" fill="#15181b">',
            full,
            "</text></svg>"
        );
        return string.concat(
            "data:application/json;base64,",
            Base64.encode(
                bytes(
                    string.concat(
                        '{"name":"', full, '","description":"A .xeno name on X Layer","image":"data:image/svg+xml;base64,',
                        Base64.encode(bytes(svg)), '"}'
                    )
                )
            )
        );
    }

    // ---- admin ----

    function setYearlyPrice(uint256[4] calldata prices) external onlyOwner {
        yearlyPrice = prices;
    }

    function withdraw() external onlyOwner nonReentrant {
        _pay(msg.sender, address(this).balance);
    }

    // ---- internals ----

    /// @dev Every change of hands drops the listing, the profile and the old owner's primary name.
    function _update(address to, uint256 id, address auth) internal override returns (address from) {
        from = super._update(to, id, auth);
        if (from != address(0) && from != to) {
            delete _names[id].price;
            delete _names[id].bio;
            delete _names[id].link;
            if (_primary[from] == id) delete _primary[from];
        }
    }

    function _pay(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert PaymentFailed();
    }
}
