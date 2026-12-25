import { TransactionHistoryTransactionResponseDto } from "../state/api";
import { saveAs } from 'file-saver';
import { formatUnits } from "viem";
import * as XLSX from 'xlsx';

function camelCaseToTitleCase<T>(camelCase: T): T {
    if (typeof camelCase !== 'string') {
        return camelCase;
    }
    // insert a space before all caps
    let titleCase = camelCase.replace(/([A-Z])/g, ' $1');
    // uppercase the first character
    titleCase = titleCase.charAt(0).toUpperCase() + titleCase.slice(1);
    return titleCase as unknown as T;
}


export function exportToExcel(data: TransactionHistoryTransactionResponseDto[]): void {
    const mappedData = data.map(d => ({
        'In Hash': d.inHash,
        'In Chain': d.inToken.chainId,
        'In Asset': d.inToken.assetType,
        'In Address': d.inToken.address,
        'In Token Id': d.inToken.tokenId,
        'In Token Decimals': d.inToken.decimals,
        'Out Chain': d.outToken.chainId,
        'Out Asset': d.outToken.assetType,
        'Out Address': d.outToken.address,
        'Out Token Id': d.outToken.tokenId,
        'Out Token Decimals': d.outToken.decimals,
        'Oracle Does Summon': d.oracleDoesSummon,
        'Amount': d.amount,
        'Amount Ethers': formatUnits(BigInt(d.amount), d.inToken.decimals),
        'In Pending': d.inPending,
        'In Transaction Hash': d.inTransactionHash,
        'In Transaction Time': d.inTransactionTime ? new Date(d.inTransactionTime) : null,
        'Out Pending': d.outPending,
        'Out Confirmed': d.outConfirmed,
        'Out Oracle Summon Transaction Status': d.outOracleSummonTransactionStatus,
        'Out Transaction Hash': d.outTransactionHash,
        'Out Transaction Time': d.outTransactionTime ? new Date(d.outTransactionTime) : null,
        'Created At': new Date(d.createdAt)
    }));

    // Generate headers from the keys of the first element in the mapped data
    // This assumes that all elements of mappedData have the same keys
    const headers = mappedData.length > 0 ? Object.keys(mappedData[0]) : [];

    // Convert headers from camel case to title case
    const titledHeaders = headers.map(camelCaseToTitleCase);

    // Create a header object
    const headerObject: any = {};
    headers.forEach((header, i) => {
        headerObject[header] = titledHeaders[i];
    });

    // Add the header object to the beginning of the mapped data
    mappedData.unshift(headerObject);

    const worksheet = XLSX.utils.json_to_sheet(mappedData, { skipHeader: true });

    const header = Object.keys(mappedData[0]);
    for (let i = 0; i < header.length; i++) {
        const cell = worksheet[XLSX.utils.encode_cell({ r: 0, c: i })] = { v: camelCaseToTitleCase(header[i]), t: 's' };
    }

    if (!worksheet['!ref']) {
        throw new Error('The worksheet is empty or not properly initialized.');
    }
    const range = XLSX.utils.decode_range(worksheet['!ref']);
    for (let i = 1; i <= range.e.r; i++) {
        for (let j = range.s.c; j <= range.e.c; j++) {
            const cell = worksheet[XLSX.utils.encode_cell({ r: i, c: j })];
            if (i % 2 === 0) {
                cell.s = { fill: { fgColor: { rgb: "FFC0C0C0" } } };
            } else {
                cell.s = { fill: { fgColor: { rgb: "FFFFFFFF" } } };
            }
        }
    }

    // Decide on your desired column widths in pixels
    const columnWidths = {
        hash: 400, // width for 'hash' columns
        address: 275, // width for 'address' columns
        amount: 200, // width for 'amount' columns
    };

    // Prepare the columns for width setting
    const wscols = header.map((headerName: string) => {
        if (headerName.toLowerCase().includes('hash')) {
            return { wpx: columnWidths.hash };
        } else if (headerName.toLowerCase().includes('address')) {
            return { wpx: columnWidths.address };
        } else if (headerName.toLowerCase() === 'amount') {
            return { wpx: columnWidths.amount };
        } else {
            return { wpx: 100 }; // Default column width
        }
    });

    worksheet['!cols'] = wscols;


    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Transactions');

    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const dataToDownload = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8' });
    saveAs(dataToDownload, 'sama_router_transactions.xlsx');
}
